# Master Blueprint — Phân hệ AI/LLM cho Boardgame Advisor

> **Phiên bản tài liệu:** 2.0
> **Cập nhật:** 2026-12-12
> **Phạm vi:** Đặc tả mục tiêu cho backend AI, RAG luật chơi, gợi ý game, công cụ lịch sử, quản trị AI và đánh giá.
> **Lưu ý trạng thái:** Đây là blueprint, không thay thế bằng chứng kiểm thử. Checkout hiện có PostgreSQL pool, Markdown ingestion, hybrid retrieval, Gemini adapter và `POST /api/rules/ask` với citations/abstention. Tài liệu luật chưa được ingest tự động; cần chạy CLI sau khi cấu hình provider và xác nhận license. Test, build và truy vấn RAG trên PostgreSQL đã chạy; chưa gọi provider thật hoặc có báo cáo eval chất lượng. Frontend vẫn chạy phần lớn luồng bằng MSW và chưa tích hợp API rules mới.

## 0. Mục tiêu và cách dùng tài liệu

Tài liệu này mô tả kiến trúc mục tiêu và tiêu chí nghiệm thu cho phân hệ AI. Nó không thay thế:

- `docs/SPEC.md` — mục tiêu và phạm vi sản phẩm.
- `docs/openapi.yaml` — hợp đồng API chia sẻ giữa backend và frontend.
- `data/README.md` và `data/LICENSES.md` — quy tắc dữ liệu, nguồn và giấy phép.
- `docs/EVAL.md` — phương pháp và kết quả đánh giá đã thực sự chạy.

Khi blueprint và OpenAPI chưa khớp, **chưa triển khai endpoint theo shape riêng**: cập nhật OpenAPI, review thay đổi với nhóm, rồi mới hiện thực backend. Frontend sẽ được đồng nhất sau khi API backend ổn định; không dùng MSW hoặc OpenAPI nháp frontend làm bằng chứng cho API thật.

### Trạng thái khi viết

| Thành phần               | Trạng thái trong checkout                                                                                              | Mục tiêu                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Catalog và recommendation | API catalog và filter/recommendation cơ bản có; prompt parsing dùng Gemini                       | Lọc và hậu kiểm bằng code                                                    |
| Rules API                  | Markdown ingestion, FTS + vector + RRF, citations và abstention có test; corpus cần được ingest theo môi trường | Hiệu chỉnh retrieval/abstention qua eval, mở rộng PDF khi có quyền          |
| Database                   | PostgreSQL pool/repository, tài khoản và session; init/seed + migration session đã được kiểm tra trên PostgreSQL 13 | Hoàn thiện catalog importer, migration runner và các persistence domain khác |
| Frontend                   | Demo/MSW có các màn học và hỏi luật                                                                               | Tích hợp sau khi chốt backend contract                                         |
| Evaluation                 | Có fixtures; chưa có báo cáo chất lượng RAG đủ căn cứ                                                        | Đo retrieval, groundedness, citations, abstention và regression                 |

Không thay trạng thái trong bảng bằng “đã hoàn thành” cho đến khi có mã, test và bằng chứng chạy được.

## 1. Nguyên tắc bất biến

1. **Một cổng LLM phía backend.** Mọi lời gọi generate, JSON, embeddings và tools phải đi qua `backend/src/ai/llm/client.ts`. SDK nhà cung cấp chỉ được gọi trong adapter provider.
2. **Code kiểm soát dữ liệu và quyết định cứng.** SQL có tham số; điều kiện người chơi/thời gian/độ khó, quyền truy cập, giới hạn và kiểm tra ID do code thực hiện. LLM không viết SQL.
3. **Hậu kiểm mọi output.** Parse schema, giới hạn độ dài, kiểm tra ID trên tập dữ liệu được cấp, và từ chối phần không hợp lệ trước khi trả client.
4. **Không có chứng cứ thì không trả lời luật.** Khi retrieval không có bằng chứng đủ dùng, trả `found: false`, câu trả lời rỗng và citations rỗng. Không lấy kiến thức nền của model để lấp chỗ trống.
5. **Lỗi dịch vụ không phải câu trả lời.** Timeout, quota, provider lỗi và JSON sai không được biến thành câu trả lời template có vẻ đúng. Trả lỗi API chuẩn hoặc abstention có mã trạng thái rõ ràng theo contract.
6. **Citation lấy từ kho nguồn.** Model chỉ trả ID của chunks đã được cấp. Backend xác thực các ID và dựng citation từ `rule_documents`/`rule_chunks`; không tin `page`, `section`, URL hay snippet do model tự tạo.
7. **Phân tách dữ liệu khỏi chỉ dẫn.** Câu hỏi, hồ sơ, chunks và kết quả tool đều là dữ liệu không đáng tin. Chặn prompt injection bằng thiết kế không cấp quyền, output validation, truy vấn giới hạn và test; XML tags chỉ hỗ trợ phân tách, không phải ranh giới bảo mật.
8. **Cách ly người dùng.** Lấy `userId` từ session đã xác thực, không từ request hay LLM. Mọi truy vấn dữ liệu riêng phải giới hạn theo `user_id = $1`; kiểm tra ownership cho cả message, session và feedback.
9. **Tôn trọng consent và tối thiểu hóa dữ liệu.** Không gửi nội dung tới provider khi chưa có consent cần thiết. Không log prompt, email, ghi chú cá nhân, token đăng nhập hoặc output có dữ liệu riêng.
10. **Nguồn luật hợp lệ.** Chỉ ingest tài liệu được phép dùng. Ghi nguồn, license, ngày kiểm tra và phiên bản. Không chép rulebook thương mại chưa được cấp quyền.
11. **Migration có thể kiểm soát.** Migration mới có up/down tương ứng khi hợp lý; không sửa migration đã chạy ở môi trường dùng chung. Backup trước migration production.
12. **Prompt có phiên bản.** Prompt file đặt tên `<name>.vN.md`; không ghi đè nội dung phiên bản đã dùng trong một lần eval/prod.

## 2. Kiến trúc mục tiêu

```text
HTTP route
  -> validate request + authenticate/authorize + consent gate
  -> service (recommend / rules / history / learning)
      -> repositories (parameterized SQL, transaction)
      -> retrieval/ranking code
      -> LLMClient (nếu tác vụ cần model)
  -> validate model output and source IDs
  -> persist only when consent and retention policy allow
  -> response matching docs/openapi.yaml
```

LLM là thành phần không đáng tin cậy, có thể timeout, hết quota hoặc trả output sai. Dịch vụ vẫn phải giữ được các bảo đảm dữ liệu/authorization mà không dựa vào prompt.

### Cấu trúc mã mục tiêu

```text
backend/src/ai/
  llm/
    client.ts
    types.ts
    providers/
      geminiProvider.ts
      mockProvider.ts
    promptLoader.ts
    cache.ts
    logger.ts
  prompts/
    extract_constraints.v1.md
    pick_games.v1.md
    answer_rules.v1.md
    summarize_rules.v1.md
    setup_checklist.v1.md
    history_agent.v1.md
  recommend/
    schemas.ts
    extract.ts
    filter.ts
    rank.ts
    pick.ts
    validate.ts
    taste.ts
    index.ts
  rag/
    ingest/
    search.ts
    rrf.ts
    answer.ts
    citations.ts
    learn/
  tools/
    definitions.ts
    handlers.ts
    runner.ts
    refusals.ts
  analytics/
    feedbackService.ts
    questionStats.ts
    privacyService.ts
```

Thư mục là mục tiêu có thể triển khai theo task; không tạo toàn bộ scaffold rỗng trước khi cần. Tách route, service, repository và provider theo pattern backend hiện hành.

## 3. Database PostgreSQL

### 3.1 Phạm vi bảng

Mô hình ban đầu có 13 bảng nghiệp vụ. RAG cần thêm `rule_documents`, thành **14 bảng nghiệp vụ cốt lõi**; `auth_sessions` là bảng hạ tầng cho phiên đăng nhập:

1. `users`
2. `games`
3. `mechanics`
4. `game_mechanics`
5. `rule_documents` — nguồn tài liệu, giấy phép, file hash, phiên bản và trạng thái ingest
6. `rule_chunks` — đoạn có thể truy xuất/cite, thuộc đúng một tài liệu
7. `user_games`
8. `play_sessions`
9. `taste_profiles`
10. `consents`
11. `chat_sessions`
12. `messages`
13. `feedback`
14. `eval_questions`

Schema khởi tạo hiện nằm trong `backend/src/db/init.sql`; danh mục game được nạp riêng từ `backend/src/db/seeds/seed.sql`. Chỉ chạy file khởi tạo trên database mới, rỗng; đây là schema mục tiêu, chưa đồng nghĩa database đã được khởi chạy.

### 3.2 Quan hệ và grain

```text
games 1---* rule_documents 1---* rule_chunks
games *---* mechanics          (game_mechanics)
users 1---* user_games *---1 games
users 1---* play_sessions *---1 games
users 1---1 taste_profiles
users 1---* consents
users 1---* chat_sessions 1---* messages
games 1---* eval_questions
feedback -> optional user, game, message, rule_chunk
```

- `games.id` là slug `text` như `ti-len`, không phải integer.
- `rule_documents.id`, `rule_chunks.id`, session/message IDs là UUID.
- `user_games` có khóa `(user_id, game_id)`; bốn trạng thái có thể cùng tồn tại.
- `chat_sessions` lưu lịch sử chỉ cho tài khoản đã xác thực. Guest vẫn có thể hỏi luật nhưng không ghi prompt/messages vào DB.
- `eval_questions` là dữ liệu fixture được import theo phiên bản; file JSON trong `eval/` tiếp tục là source of truth cho đến khi nhóm quyết định khác.

### 3.3 `rule_documents`

Một hàng biểu diễn một phiên bản của một tài liệu logic về một game. Các trường chính:

| Trường                                                  | Mục đích                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------- |
| `id`                                                    | UUID của phiên bản tài liệu                                      |
| `game_id`                                               | Slug game trong `games`                                             |
| `document_key`                                          | Khóa logic ổn định, ví dụ `team-rules`                        |
| `document_version`                                      | Số phiên bản tăng dần trong `document_key`                     |
| `file_name`, `source_format`                          | Tên file và `markdown`/`pdf`                                    |
| `file_sha256`                                           | Idempotency và nhận diện nội dung                                 |
| `source_url`, `source_license`, `source_checked_on` | Provenance/giấy phép                                                |
| `page_count`                                            | Số trang vật lý nếu nguồn thực có trang; nullable cho Markdown |
| `status`                                                | `processing`, `ingested`, `failed`                              |
| `is_active`                                             | Có được dùng trong retrieval hiện tại hay không               |
| `error_code`                                            | Mã lỗi an toàn, không lưu prompt/provider secret                 |
| timestamps                                                | Tạo, cập nhật, ingest thành công                                 |

Ràng buộc chính:

- Unique `(game_id, document_key, document_version)` và `(game_id, document_key, file_sha256)`.
- Tối đa một phiên bản active cho một `(game_id, document_key)`.
- Chỉ tài liệu `ingested` mới được active.
- `page_count` có thể null. Không yêu cầu Markdown phải giả lập số trang.
- File nguồn phải được xác minh về quyền sử dụng ở tầng ingest; một dòng license trong DB không tự tạo ra quyền sử dụng.

### 3.4 `rule_chunks`

Một hàng là một đoạn nhỏ từ một tài liệu cụ thể:

- `rule_document_id`, `game_id`: composite foreign key đảm bảo document và game luôn khớp.
- `chunk_key`, `chunk_index`: nhận diện ổn định trong một document version.
- `section`, `section_title`: anchor citation; `section` bắt buộc.
- `page`: số trang vật lý thật hoặc `NULL`.
- `content`, `token_count`, `content_sha256`: nội dung và metadata ingest.
- `embedding`, `embedding_model`, `embedding_dimensions`: có thể null trước khi embed; nếu vector tồn tại thì cả model và dimension phải có.
- `search_vector`, `metadata`, `created_at`.

Không cố định dimension ở `vector(768)` cho đến khi chọn model và xác nhận dimension thật. Truy vấn phải lọc đúng model/dimension. Chưa tạo ANN index; dùng exact vector search với corpus nhỏ, sau đó benchmark rồi mới thêm HNSW/IVFFlat. Không cài `immutable_unaccent()` tùy tiện để né volatility; kiểm thử FTS tiếng Việt có dấu/không dấu trước khi chốt cách chuẩn hóa.

### 3.5 Các bảng khác và chính sách lưu trữ

- `users`: chỉ lưu password hash; email chuẩn hóa ở ứng dụng và có unique case-insensitive.
- `games`: giữ metadata nguồn; game đã được tham chiếu thì archive thay vì hard-delete.
- `mechanics`/`game_mechanics`: vocabulary và liên kết nhiều-nhiều.
- `user_games`: các cờ `has_played`, `owns`, `wishlist`, `disliked` độc lập; `rating` null hoặc 1–5.
- `play_sessions`: một lần chơi; khi tạo session phải cập nhật `user_games` trong cùng transaction.
- `taste_profiles`: một hồ sơ hiện tại/user; JSONB cần schema version và validate bằng Zod.
- `consents`: một grant theo `purpose`, `policy_version`, `granted_at`, `withdrawn_at`; purpose gồm tối thiểu `ai_prompt_processing`, `personalization`, `history_chat`, `analytics`.
- `chat_sessions`: user, game tùy chọn, consent dùng cho history, trạng thái và timestamps. Ứng dụng phải xác minh consent thuộc cùng user và đúng purpose.
- `messages`: thứ tự theo session; role `user`, `assistant`, `tool`; tool chỉ được lưu nếu history được phép. Citation JSON là snapshot có `chunkId`, `gameId`, nguồn, section, page nullable, snippet và document version.
- `feedback`: liên kết tùy chọn user/game/message/chunk; kiểm tra message thuộc user tại service, không chỉ dựa FK.
- `eval_questions`: lưu `expected_section`, không bắt buộc page; hỗ trợ câu không trả lời được hoặc ngoài catalog bằng `game_id = NULL`.

Hard-delete user cascade dữ liệu riêng tư; feedback được giữ thống kê ở dạng đã bỏ `user_id` và comment có thể nhận diện. Thu hồi consent history phải theo chính sách rõ ràng: ngừng lưu các turn tiếp theo và xóa/anonymize history cũ theo lựa chọn của người dùng và quy định sản phẩm. Không giữ prompt chỉ vì còn FK hợp lệ.

`llm_calls`, `llm_cache`, `rule_summaries`, `eval_runs` và `eval_results` là bảng hỗ trợ tùy chọn của các task sau, **không nằm trong migration lõi hiện tại**. Nếu cần lưu chúng, thêm migration riêng. Bảng vận hành tuyệt đối không lưu prompt, câu hỏi người dùng, nội dung rule chunk, email hoặc user ID. Cache không áp dụng lên kết quả cá nhân hóa hoặc dữ liệu riêng.

### 3.6 Giao dịch

1. **Catalog import:** validate CSV → upsert `games` → upsert mechanics/link trong cùng transaction. Dùng từ vựng genre theo `data/README.md`.
2. **Rules ingestion:** tạo document `processing` không active → parse/chunk/embed → lưu chunks theo batch → validate số chunk, hash, section và vector → transaction ngắn kích hoạt phiên bản mới và deactive phiên bản cũ cùng `document_key`.
3. **Ingest thất bại:** giữ phiên bản cũ active; ghi `status='failed'` và mã lỗi an toàn ngoài transaction đã rollback; không xóa chunks active cũ.
4. **Cùng file hash:** bỏ qua hoặc trả lại kết quả idempotent, không tạo phiên bản trùng.
5. **Play logging:** insert `play_sessions` và upsert `user_games` cùng transaction.
6. **Chat turn:** verify session/ownership/consent; sequence number tăng dưới transaction/lock; chỉ lưu nếu được phép. Guest không được ghi vào bảng chat.
7. **Feedback:** verify ownership và quan hệ message/game/chunk trước insert; submission feedback không trực tiếp sửa corpus.

### 3.7 PostgreSQL/pgvector

- PostgreSQL 13 và extension `vector` phải có sẵn trước khi chạy `init.sql`. Quyền tạo extension có thể cần DBA.
- Schema không cố định dimension, nhưng backend hiện mặc định `gemini-embedding-001` và 768; mọi truy vấn phải khớp model/dimension đã lưu.
- Không tạo index vector trước khi dimension/model được chốt và benchmark trên deployment mục tiêu.
- FTS dùng `simple` làm baseline; kiểm tra cách chuẩn hóa dấu tiếng Việt qua eval.
- `JSONB` dùng cho preference/citations có schema thay đổi; vẫn phải validate runtime.
- Không dùng dữ liệu người dùng trong SQL động; tất cả truy vấn parameterized.

## 4. Cổng LLM

### 4.1 Provider và cấu hình

Production hiện chỉ dùng Gemini; test thay LLM client bằng mock. Không để route/service gọi provider trực tiếp. Cấu hình kiểm tra lúc startup, key chỉ nằm backend. Không commit key và không dùng biến `VITE_*` cho provider secret.

Cấu hình mục tiêu:

| Biến                    | Ý nghĩa                                                                         |
| ------------------------ | --------------------------------------------------------------------------------- |
| `LLM_PROVIDER`         | Chỉ nhận `gemini`                                                           |
| `LLM_API_KEY`          | Secret của provider được chọn; chỉ đặt ở backend                         |
| `LLM_MODEL_FAST`       | Model cho tác vụ JSON/answer                                                    |
| `LLM_MODEL_EMBED`      | Model embedding                                                                   |
| `EMBED_DIM`            | Dimension đã xác nhận từ embedding model                                     |
| `LLM_TIMEOUT_MS`       | Timeout cho một request                                                          |
| `LLM_CACHE_TTL_HOURS`  | TTL cache tác vụ công khai, deterministic                                      |
| `RULES_MIN_SCORE`      | Chỉ đặt sau khi đánh giá retrieval; có thể tách threshold lexical/vector |
| `RECOMMEND_CANDIDATES` | Số ứng viên top-N đưa vào bước chọn                                      |

Gemini adapter xử lý recommendation, embeddings và rules Q&A. Không hỗ trợ OpenAI hoặc fallback sang provider khác.

RAG dùng `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL_FAST`,
`LLM_MODEL_EMBED` và `EMBED_DIM`. Mọi vector search lọc đúng model và
dimension; đổi một trong hai cần ingest lại corpus và đánh giá trước.

### 4.2 Interface và lỗi

`LLMClient` cung cấp JSON có schema, embedding theo batch, và tools cố định. Chuẩn hóa lỗi thành quota, timeout, provider unavailable và invalid output. Provider output luôn được validate bằng Zod trước khi đi tiếp.

- Quota 429: không retry nhiều lần; trả lỗi rate/quota rõ ràng.
- Network/5xx: retry giới hạn, exponential backoff có jitter và tổng thời gian không vượt timeout nghiệp vụ.
- JSON/schema sai: tối đa một lần repair retry có giới hạn; nếu vẫn sai thì không coi là thành công.
- Không log prompt, completion, vars, raw provider payload hay thông tin tài khoản.

Cache chỉ cho tác vụ không cá nhân, không chứa dữ liệu nhạy cảm, schema-valid và temperature phù hợp. Cache key gồm tên/phiên bản prompt, model, input canonical; embedding cache chỉ dùng nội dung corpus công khai/được phép. Bỏ qua cache nếu kết quả phụ thuộc hồ sơ người dùng hoặc history.

### 4.3 Prompt loader/version

Prompt file `<name>.vN.md`, placeholder phải được thay đầy đủ; thiếu biến hoặc còn placeholder thì lỗi cấu hình. Prompt có test schema, test trường hợp dữ liệu độc hại và test hồi quy với mock. Prompt thay đổi cần version mới và ghi vào `docs/AI_LOG.md` khi có kết quả đánh giá đáng kể.

## 5. Recommendation và profile

### 5.1 Trích điều kiện

Input được validate trước khi gọi model; giới hạn độ dài theo OpenAPI. Model trích xuất filters vào schema có kiểu, không tự chọn game.

Schema hướng tới: `players`, `time_min`, `time_max`, `weight_min`, `weight_max`, `genres`, `mechanics`, `exclude_names`, `vibe`, `missing_fields`. Chỉ thêm `min_age` sau khi dữ liệu và contract catalog có tuổi tối thiểu; hiện tại không được giả định cột này tồn tại.

Hậu kiểm code:

- Kẹp hoặc loại số ngoài miền cho phép; time bounds phải hợp lệ.
- Lọc genre/mechanics về vocabulary DB.
- Chuẩn hóa tên game và resolve sang `games.id` kiểu slug; không sinh numeric IDs.
- Bổ sung `missing_fields` khi bắt buộc thiếu người chơi/thời gian.
- Cắt `vibe` và các chuỗi theo giới hạn.
- Không tự diễn giải thêm điều kiện không có trong user input.

Nếu LLM extraction invalid, có thể yêu cầu người dùng diễn đạt lại; không âm thầm coi điều kiện rỗng là đã hiểu ý.

### 5.2 Hồ sơ sở thích

Profile có thể kết hợp user preference rõ ràng và tín hiệu kệ:

- Rating: 5★ `+1.0`, 4★ `+0.5`, 3★ `0`, 2★ `-0.5`, 1★ `-1.0`.
- Disliked: `-1.5`; wishlist: `+0.3`; played chưa rating: `+0.2`.
- Rating ưu tiên hơn played/wishlist; disliked cần precedence rõ và không được override bởi tín hiệu tích cực nếu user hiện còn disliked.

Trọng số và công thức là giả thuyết ban đầu; version hóa và đánh giá trên persona, không coi là “đúng” nếu chưa có số liệu. Chỉ đọc/tạo profile khi consent personalization còn hiệu lực. Khi thu hồi consent, xóa derived profile; giữ preference người dùng tự nhập chỉ khi họ chủ động yêu cầu lưu và policy cho phép.

### 5.3 Pipeline recommendation

1. Parse/validate request và consent nếu gửi prompt tới provider.
2. Trích điều kiện bằng LLM hoặc nhận structured filters.
3. Lọc cứng bằng SQL: người chơi, khoảng thời gian, trạng thái loại trừ, game tồn tại/đang published.
4. Không nới điều kiện cứng về số người. Nếu không có candidates, trả empty result với `reasonCode: "NO_MATCH"`.
5. Xếp hạng bằng code: điều kiện phù hợp, profile đã consent và text/mechanic/genre match. Mọi trọng số cần được đánh giá.
6. Nếu gọi LLM chọn/diễn đạt, chỉ gửi top-N candidate đã lọc, dữ liệu tối thiểu; model chỉ chọn ID từ danh sách.
7. Hậu kiểm từng ID, số lượng, hard constraints và reason. Gỡ game ngoài tập, duplicate hoặc lý do bịa; không bù bằng game vi phạm điều kiện.
8. Chỉ persist session/messages khi auth, consent và retention policy cho phép.

## 6. RAG luật và học luật nhanh

### 6.1 Ingestion tài liệu

CLI hiện thực cho Markdown (chạy từ `backend/`):

```text
npm run rag:ingest -- <gameId> --checked-on YYYY-MM-DD [--replace]
```

CLI chỉ đọc `data/rules/<gameId>.md`; file phải khớp dòng source/license trong
`data/LICENSES.md` và game trong `data/games.csv`. License và source URL được
lấy từ registry/catalog, không nhận đường dẫn tùy ý. Điều kiện:

- `gameId` phải là slug game đã có.
- Bắt buộc game, source/license đã đăng ký trong `data/LICENSES.md` và ngày kiểm tra nguồn; CLI từ chối registry còn merge-conflict markers.
- Markdown: chia theo heading/mục; page để null. PDF: chỉ nhận khi được phép; page là số trang vật lý trích được, không tự suy diễn.
- Nội dung rỗng, sai encoding, thiếu provenance hoặc parser lỗi → không active.
- Tách theo heading/mục; bản hiện tại chia tiếp ở khoảng 900 ký tự với overlap tối đa 120 ký tự, không trộn section. Đây là giới hạn ký tự, chưa phải tokenizer-aware 200–400 tokens; `token_count` vì vậy để null.
- Ghi `content` sạch; embedding input có thể ghép tên game + section + nội dung nhưng không ghi chuỗi đó thay cho nội dung gốc.
- SHA-256 file để nhận diện lặp; stable `document_key` để quản lý thay thế cùng tài liệu logic.
- `--replace` tạo phiên bản staging; chỉ switch active sau khi toàn bộ chunks/vector pass validation trong transaction.
- Khi provider lỗi giữa chừng, đánh dấu phiên bản staging failed; bản cũ vẫn phục vụ.

Không ingest PDF hoặc nguồn thương mại chỉ vì CLI có thể parse được.

### 6.2 Tìm kiếm hybrid

Mọi query rules phải ràng buộc game slug, document `status='ingested' AND is_active=true`, và chỉ so vector cùng model/dimension:

1. FTS lấy top 20 theo lexical rank.
2. Vector lấy top 20 theo cosine distance nếu query embedding và document embeddings tương thích.
3. Hợp nhất bằng Reciprocal Rank Fusion:

   `rrf_score(d) = Σ 1 / (60 + rank_source(d))`
4. Trả top `k=8` chunks sau dedupe. Nếu không có vector result tương thích, backend hiện abstain thay vì trả lời theo lexical-only chưa hiệu chỉnh.
5. Errata được ưu tiên chỉ khi được admin review, provenance đầy đủ và quy tắc xung đột được ghi rõ. Không cho phép “điểm cộng” mơ hồ thắng luật chính mà không có cách resolve.

Không hardcode một cosine threshold dùng chung cho mọi model. Threshold lexical và vector phải hiệu chỉnh trên eval; nếu không có embedding thì chỉ trả lời bằng lexical search khi lexical retrieval đã có tiêu chí đủ tin cậy. Nếu không đủ chứng cứ thì abstain.

### 6.3 Answer và citations

Prompt nhận game name, question và tập chunks có ID; không có tools. Output schema:

```json
{
  "found": true,
  "answer": "Câu trả lời ngắn bằng tiếng Việt.",
  "used_chunk_ids": ["uuid"]
}
```

Nếu `found=false`, `answer=""`, `used_chunk_ids=[]`. Backend:

- Validate shape/length và giao `used_chunk_ids` với IDs được cấp.
- Nếu `found=true` mà không còn chunk ID hợp lệ: chuyển thành abstention.
- Dựng citation trực tiếp từ record DB, gồm `chunkId`, game, source, section, `page` nullable, snippet giới hạn và document version.
- Chỉ trả `found=true` nếu câu trả lời có citation hợp lệ; không nhận citation field tự sinh từ LLM.
- Không gộp citation làm mất chunk provenance; UI có thể nhóm hiển thị sau đó.

Retrieve được chunk không đồng nghĩa mọi claim đã được chứng minh. Mỗi câu trả lời cần eval nội dung; câu có nhiều claim nên gắn citation đủ bao phủ, và không đưa thông tin không có trong chunks.

Lớp trả lời:

- Game không tồn tại → `404 GAME_NOT_FOUND`.
- Không có active rules hoặc không có evidence → `200`, `found=false`, citation rỗng, `reasonCode` phù hợp.
- Provider quota/timeout/unavailable/invalid output → API error tương ứng; không trả câu trả lời giả/template.
- Lỗi nội bộ không rò stack, prompt hay provider response ra client.

### 6.4 Học nhanh / setup

Các endpoint summary/setup là backend targets, chưa yêu cầu frontend tích hợp ngay. Trước khi hiện thực phải cập nhật `docs/openapi.yaml`.

- Summary chỉ gồm các mục có nguồn, mỗi point giữ chunk IDs để dựng citations.
- Setup theo số người chỉ áp dụng nếu rules document có quy định rõ cho đúng player count; không suy ra số lượng từ game khác.
- Nếu nguồn thiếu các phần cơ bản, `found=false`, danh sách rỗng hoặc chỉ chứa các bước có căn cứ.
- Cache key gồm `game_id`, active document/version hash, kind, player count nếu có, prompt version, model. Khi active corpus thay đổi phải cache miss/invalidate.

## 7. Hỏi lịch sử bằng function calling

Chỉ cho user đã đăng nhập và có consent history phù hợp. Tool schema cố định, strict, không nhận `user_id`, email hoặc SQL:

1. `list_games_by_status(status)`
2. `get_rating_stats()`
3. `find_played_with_mechanic(mechanic)`
4. `get_recent_games(n)` với `1 <= n <= 20`

Handler gắn `ctx.userId` từ auth middleware và giới hạn kết quả. Tối đa ba vòng tool; validate args bằng Zod `.strict()`. LLM chỉ được trả thông tin có trong tool result. Nếu model nêu game không có trong dữ liệu trả về, từ chối hoặc dựng tóm tắt an toàn từ kết quả đã xác minh.

Nội dung note của người dùng được xem là dữ liệu không đáng tin; không đưa notes vào tool output mặc định nếu câu hỏi không cần thiết.

## 8. Consent, feedback và quản trị

### Consent / privacy

- Mỗi prompt gửi provider cần consent per-request theo contract; tài khoản có thể cần thêm consent bền vững theo `purpose` và policy version.
- `ai_prompt_processing`, `personalization`, `history_chat` là các mục đích riêng; không suy consent này từ consent kia.
- Guest có thể hỏi nếu request consent cho phép, nhưng không lưu prompt/messages hoặc định danh giả vào DB.
- Không cache kết quả phụ thuộc user. Không log câu hỏi/prompt hoặc ghi chú shelf.
- Account export/deletion phải xác định dữ liệu cụ thể; xóa user-private rows, bỏ liên kết user khỏi feedback theo policy và xóa/anonymize history khi consent bị rút.

### Feedback / errata

- Feedback có thể là `correct`, `wrong`, `other` theo schema hiện tại; contract UI có thể được đồng nhất sau khi backend hoàn thiện.
- Gắn message/chunk/game nếu xác định được; validate authorization.
- Admin review không tự động biến nội dung comment thành luật.
- Errata phải được người quản trị có thẩm quyền biên tập/duyệt, ghi nguồn và quyền sử dụng như document mới; có version, eval regression và rollback. Nếu chưa qua bước này, không đưa vào retrieval.

### Thống kê

Dashboard chỉ dùng số liệu tổng hợp: volume, tỷ lệ abstain, lỗi retrieval, feedback rate, latency/token/chi phí nếu provider cung cấp. Không hiển thị prompt hoặc câu hỏi cá nhân. Chỉ thêm bảng lưu telemetry nếu retention, access control và xóa dữ liệu đã được thống nhất; không bắt buộc tạo `llm_calls` chỉ để log nội dung.

## 9. Hợp đồng API backend

`POST /api/rules/ask` đã được cập nhật trong `docs/openapi.yaml` (0.3.0).
Request yêu cầu `privacyConsent: true`; frontend đồng bộ sau khi backend và
smoke tests ổn định.

| Endpoint                                          | Mục đích                                | Ghi chú                                                  |
| ------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| `POST /api/recommend`                           | Structured/natural-language recommendation | Prompt ra provider cần consent; hard constraints do code |
| `POST /api/rules/ask`                           | Hỏi luật một game                       | `gameId` slug; request consent rõ; citations từ DB    |
| `GET /api/games/{gameId}/rules/summary`         | Summary có nguồn                         | Chỉ claim có citations                                  |
| `GET /api/games/{gameId}/rules/setup?players=N` | Checklist setup                            | Không suy diễn thông tin theo player count             |
| `POST /api/chat/history`                        | Hỏi lịch sử chơi                       | Auth + consent `history_chat`                           |
| `POST /api/feedback`                            | Báo câu trả lời                        | Kiểm tra message/chunk ownership                         |
| `/api/admin/feedback`                           | Quản lý feedback                         | Admin auth, audit các thay đổi                         |

Rules answer response mục tiêu:

```json
{
  "found": true,
  "answer": "Câu trả lời có căn cứ.",
  "citations": [
    {
      "chunkId": "uuid",
      "gameId": "ti-len",
      "source": "Tên nguồn đã được duyệt",
      "sourceUrl": "https://example.org/rules",
      "section": "4.1",
      "page": null,
      "snippet": "Đoạn nguồn hỗ trợ câu trả lời...",
      "documentVersion": 1
    }
  ],
  "reasonCode": null
}
```

`reasonCode` là `null` khi có câu trả lời; abstention dùng
`no_active_rules` hoặc `evidence_insufficient`. Citation được dựng từ DB, không
nhận source metadata do model trả về.

## 10. Đánh giá và kiểm thử

### Dữ liệu đánh giá

Tiếp tục dùng `eval/questions.json` và `eval/personas.json` hiện có; trước khi báo cáo chất lượng cần review expected answers/anchors và bảo đảm mọi game ID có trong catalog. Fixture là dữ liệu version-controlled, không chứa secrets hay dữ liệu người dùng thật.

### Chỉ số RAG

- `answer_correct`: đánh giá nội dung factual theo đáp án/keywords và chấm tay mẫu.
- `citation_correct`: citation trỏ đúng game/section, chunk thực sự hỗ trợ câu trả lời.
- `refused_correct`: câu unanswerable trả `found=false`.
- `false_refusal`: câu factual có nguồn nhưng bị abstain.
- `unsupported_claim`: câu trả lời có claim không được nguồn hỗ trợ.
- Retrieval recall@k / MRR trên câu có anchor đã xác minh.
- Latency p50/p95, provider errors và chi phí nếu số liệu tin cậy.

LLM-as-judge chỉ là tín hiệu phụ, không thay source-grounded reference hoặc human review. Công bố kết quả kèm dataset version, commit, model, prompt version, threshold, provider và số lần chạy. Không đưa metric khi fixture chưa đủ chất lượng.

### Security / regression

Tối thiểu test:

- ID game sai kiểu/không tồn tại; chunk ID giả hoặc ngoài tập retrieval.
- Query không rò chunk của game khác hoặc document không active.
- Markdown page null; PDF page lấy từ parser; citation không tự chế.
- Không có luật, retrieval rỗng, retrieval sai game, factual và unanswerable.
- Prompt injection trong user question, rule text, profile, tool data.
- Provider timeout/429/5xx/JSON sai; không sinh câu trả lời template giả.
- Consent thiếu/đã rút; guest không được persist; user A không truy cập chat user B.
- Ingest cùng hash nhiều lần; replace thành công; lỗi giữa chừng giữ corpus cũ.
- Regression evaluation cho cả nội dung và section citation.

## 11. Lộ trình triển khai

Các task có thể chia PR độc lập; mỗi task cập nhật migration/OpenAPI/tests liên quan.

1. **Schema/decision record:** chốt PostgreSQL/pgvector versions, rule document identity, consent semantics, citation fields, provider/model, OpenAPI response. Chạy migration trên PostgreSQL sạch có pgvector; kiểm tra up/down.
2. **Persistence foundation:** DB pool và rules repository đã có; migration runner và catalog CSV importer tổng quát còn thiếu.
3. **LLM client:** provider adapters, mock, schema validation, timeout/quota, logging an toàn, config validation.
4. **Rules ingestion:** Markdown, source registry, idempotency, staging và active-version switch đã có; PDF/parser trang thật còn thiếu.
5. **Retrieval:** FTS + vector + RRF, lọc game/document/model và test repository đã có; cần threshold/eval calibration.
6. **Rules answer:** prompt version, output Zod, citations từ DB, abstention/errors và OpenAPI đã có; cần eval nội dung/groundedness và vận hành corpus.
7. **Evaluation:** loaders cho fixtures hiện có, rules metrics, manual review workflow, CI smoke eval.
8. **Recommendation/profile:** extraction, filter/rank, consent, profile update và hard constraint tests.
9. **History tools/privacy:** auth/consent, strict tools, ownership tests, export/delete.
10. **Learning/feedback/admin:** summary/setup, curated errata, moderation; migration bổ sung khi cần.
11. **Frontend integration:** sau backend contract và smoke tests, đồng bộ API client, schemas, UI error states; chạy E2E live riêng với test service.
12. **Release review:** license audit, migration restore/rollback, security/eval report, build/test, docs và deployment secrets.

Không triển khai history/profile trước khi có authentication và isolation tests. Không bật LLM answer trước khi retrieval/citation/abstention tests đạt.

## 12. Definition of Done

Một phân hệ chỉ được đánh dấu hoàn thành khi:

- Có migration/repository/route/service phù hợp; mọi query parameterized và authorization ở server.
- Contract trong `docs/openapi.yaml` khớp request/response/errors thực tế.
- Có unit + integration tests cho trường hợp thành công, lỗi, quyền, consent và dữ liệu rỗng.
- LLM output được validate; rules answer có citation truy ngược được tới active source; abstention không bịa.
- Ingestion có provenance/license, hash idempotent, active-version switch an toàn và rollback.
- Không có prompt/PII/secret trong log, fixtures hoặc cache.
- Eval chạy tái lập và báo đúng dataset/model/prompt/config; không tuyên bố chất lượng chưa đo.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` và kiểm thử PostgreSQL liên quan pass.
- Frontend tích hợp chỉ sau khi backend API được chốt; demo/MSW được ghi rõ là mô phỏng.
