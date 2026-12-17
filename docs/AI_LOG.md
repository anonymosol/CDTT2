# AI usage log

Record meaningful AI-agent use during the project so the team can compare
assisted and unassisted work.

For each entry, capture:

- Date and contributor
- Tool/model and task
- Prompt or a link to the prompt
- Useful output and changes accepted/rejected
- Errors or incorrect suggestions and how they were corrected
- Approximate time with AI and estimated time without AI

## 2026-11-07 — Frontend Khám phá (Thành viên 3)

- **Người yêu cầu:** thành viên phụ trách frontend, thông qua chat này.
- **Công cụ:** Codex trong phiên làm việc hiện tại; chưa sử dụng GitHub Copilot
  để thực hiện các thay đổi này. Không có số liệu so sánh công cụ hoặc thời gian
  tiết kiệm được thực đo.
- **Yêu cầu thực tế:** “Hãy thay tôi làm nhiệm vụ Thành viên 3 — Frontend Khám phá
  (kiêm trưởng thiết kế). Trình bày, giải thích mọi bước thực hiện để tôi nắm được
  quy trình thực hiện.”
- **Phân tích:** kiểm tra repo sạch ở main, đọc chỉ dẫn/SPEC/OpenAPI. Frontend
  chưa có package.json; backend nghiệp vụ chưa sẵn sàng; API chỉ có bản nháp GET games.
- **Thiết kế:** tạo hệ thống nền giấy/xanh lá, SVG gốc, wireframe desktop/mobile,
  luồng tìm–gợi ý–lưu, nhiều nhãn kệ, merge và phân biệt demo/live.
- **Hiện thực:** nhánh feature/frontend-discovery; React/Vite/TS/Tailwind, client
  sinh kiểu, Zod, MSW, IndexedDB, tài khoản mẫu, PWA; không đặt API key phía client.
- **Kiểm thử:** TypeScript, 15 test logic/component, 16 tình huống E2E trên hai
  viewport, kiểm tra trực quan 6 route × 4 độ rộng, build và kiểm tra PWA/demo.
- **Lỗi và chỉnh sửa:** bổ sung accessible name cho select, sửa toggle bộ lọc,
  xử lý user state khi 401, inert/focus cho menu mobile, đổi font hỗ trợ tiếng Việt.
  Test đếm sai số fixture được sửa sau khi đối chiếu dữ liệu, không thay dữ liệu.
  Kiểm tra PWA được sửa để đợi worker ready rồi điều hướng lại đúng lifecycle.
- **Bằng chứng trong repo:** frontend/src, frontend/e2e, frontend/src/tests,
  docs/screenshots, docs/DESIGN.md, docs/FRONTEND_GUIDE.md, docs/report/FRONTEND.md.
- **Đầu ra cần review:** schema thêm trong docs/openapi.yaml là đề xuất tích hợp,
  không phải xác nhận backend đã có các API. Review trong PR trước merge.
- **Giới hạn:** game/luật mẫu hư cấu, gợi ý không gọi LLM, đăng nhập không xác thực
  mật khẩu thật, Google chưa tích hợp. Chưa khảo sát người dùng hoặc so sánh Copilot.
- **Thời gian:** không ghi đồng hồ bắt đầu/kết thúc riêng cho từng tác vụ;
  không đưa ra con số thực đo hay ước lượng hiệu suất chưa có căn cứ.

Người học cần dùng Copilot review/giải thích mã hoặc thực hiện một tác vụ thật,
lưu prompt/output/diff và kiểm chứng vào mục riêng. Không sửa tên công cụ ở mục này.

## 2026-11-13 — Rà soát phạm vi Thành viên 3

- **Công cụ** Codex.
- **Yêu cầu** Đối chiếu bản Frontend Khám phá với khung sườn và kiểm tra nhánh riêng trước khi đưa mã lên GitHub.
- **Điều chỉnh** Bỏ giao diện học luật mẫu, xuất/xóa tài khoản, trang giới thiệu và sắp xếp danh sách. Thêm đủ bốn trạng thái và chọn sao trên thẻ game. Đưa schema đề xuất vào bản nháp OpenAPI của frontend để nhóm backend duyệt.
- **Kiểm chứng** TypeScript, 15 ca Vitest, 16 ca Playwright trên hai kích thước, build live/demo và smoke test PWA. Xem `docs/FRONTEND_VALIDATION.md`.
- **Phối hợp** Kiểm tra merge mô phỏng cho thấy xung đột với nhánh Học luật/Quản trị tại các tệp nền. Phần so sánh công cụ theo mục 7 còn chờ các lượt thử thực tế.
## Entries

### 2026-10-31 — thành viên 4 — soạn bộ luật và bộ câu hỏi đánh giá

- **Tool/model:** ZCode (agent GLM) trong môi trường làm việc cục bộ, làm việc
  theo chỉ đạo của thành viên 4.
- **Task:** (1) khảo sát và nhập 14 game dân gian/public domain vào
  `data/games.csv`; (2) tự soạn 10 bộ luật vào `data/rules/`; (3) soạn
  `eval/questions.json` (64 câu) + `eval/README.md` định nghĩa schema chấm.
- **Prompt:** chỉ đạo dạng hội thoại ("Tạo feat và bắt đầu làm", "Làm tiếp
  nhiệm vụ của tôi không cần đợi ai", "Ok"); không lưu prompt gốc từng ký tự.
- **Kết quả chấp nhận:** toàn bộ dữ liệu trên; 14 URL nguồn Wikipedia được
  verify HTTP 200 trước khi nhập; CSV và JSON được script kiểm tra tự động
  (số cột, id duy nhất, anchor khớp bộ luật).
- **Lỗi AI mắc phải / cách sửa:** (1) script validate lần đầu quên thư mục con
  `rules/` và dùng ngưỡng độ dài tùy ý gây báo lỗi nhầm — sửa path, nới ngưỡng;
  (2) ban đầu định gộp luật "chặt" của Tiến Lên theo trí nhớ — rủi ro sai biến
  thể, xử lý bằng cách ghi rõ "bản quy ước chuẩn của nhóm" + mục Biến thể để
  nhóm rà soát; (3) demo JS bị lỗi regex trong script kiểm tra (không phải lỗi
  sản phẩm) — tách bước kiểm tra.
- **Cần người review:** các quy ước chuẩn trong 10 bộ luật (chặt Tiến Lên,
  người chia 8 lá Phỏm, cái dừng ≥16 Xì Dách...) và 64 đáp án trong
  `questions.json` phải được thành viên khác kiểm chứng lại trước khi merge.
- **Thời gian:** với AI khoảng 45–60 phút toàn bộ; ước tính tự làm (tra nguồn,
  tự viết 10 bộ luật, tự soạn 64 câu) khoảng 6–10 giờ.

### 2026-11-01 — thành viên 4 — chương báo cáo 1 và bộ persona đánh giá

- **Tool/model:** ZCode (agent GLM), kèm tìm kiếm web để khảo sát giải pháp
  có sẵn.
- **Task:** (1) viết chương 1 báo cáo (giới thiệu, mục tiêu, khảo sát phần
  mềm có sẵn) vào `docs/report/`; (2) soạn `eval/personas.json` 20 persona
  cho chỉ số Hit@5 và cập nhật schema + cách chấm đề xuất trong
  `eval/README.md`.
- **Prompt:** chỉ đạo hội thoại ngắn ("tiếp tục"); các truy vấn khảo sát:
  số liệu BGG, số liệu BGA 2025, các trợ lý AI luật boardgame kiểu RAG.
- **Kết quả chấp nhận:** chương 1 (178 dòng, 4 nguồn có URL + ngày truy cập);
  20 persona phủ đủ phổ người chơi (2 persona cold-start để test khởi động
  nguội), mọi id game tham chiếu đều nằm trong `data/games.csv`.
- **Lỗi AI mắc phải / cách sửa:** số liệu game của BGA không có con số công
  khai kiểm chứng được trong kết quả tìm kiếm — xử lý bằng cách chỉ dùng số
  liệu từ bài "Year in re-Play" chính thức của nền tảng (giờ chơi, số bàn),
  không bịa số game; các dự án AI cá nhân (Tabletop Assistant, Board Game
  Guru) không có trang chính thức — ghi rõ trong tài liệu tham khảo là
  "hiện tượng chưa kiểm chứng", không dùng làm số liệu định lượng.
- **Cần người review:** phần định vị đề tài (mục 1.5) cần cả nhóm đọc vì ảnh
  hưởng cách trình bày toàn bộ báo cáo; cách tính Hit@5 đề xuất trong
  `eval/README.md` cần thành viên 2 xác nhận trước khi viết runner.
- **Thời gian:** với AI khoảng 40 phút; ước tính tự làm khoảng 4–5 giờ.

### 2026-11-01 — thành viên 4 — kiểm tra chéo toàn bộ sản phẩm với nguồn thật

- **Tool/model:** ZCode (agent GLM); WebFetch đọc trực tiếp 8 bài Wikipedia
  được trích trong `data/LICENSES.md` (Tiến Lên, Phỏm, Xì Dách, Yacht,
  Dominoes, Ludo, Draughts, Gomoku).
- **Task:** double-check toàn bộ sản phẩm đã làm theo khung đề tài — đúng
  phạm vi thành viên 4, không có nội dung bịa.
- **Phát hiện sai lệch so với nguồn (đã sửa cùng ngày):**
  1. `ti-len.md`: thứ tự chất viết ngược so với nguồn (nguồn: Cơ ♥ cao
     nhất); luật chặt thiếu trường hợp tứ quý chặt được đôi heo; cấm 2
     trong đôi thông trong khi nguồn ghi biến thể cho phép.
  2. `phom.md`: định nghĩa "cạ" sai (nguồn: cạ là 2 lá chờ, không phải 3
     lá); giới hạn gửi 3 lá không có trong nguồn (nguồn: không giới hạn);
     lá của người chia không khớp mô tả nguồn.
  3. `xi-dach.md`: "xì bàn" theo nguồn là 2 lá A (không phải A + 10 —
     tổ hợp A+10 là "xì dách"); "ngũ hành nhỏ/lớn" không có trong nguồn,
     đúng là "ngũ linh" (5 lá dưới 21, thắng tuyệt đối); bằng điểm là hòa
     "chạy làng" chứ không phải cái thắng hòa.
  4. `yacht.md`: "bốn giống nhau" tính tổng 4 lá giống nhau, không phải cả
     5 lá.
  5. `domino.md`: bị chặn thì người gây chặn thắng và nhận điểm đối thủ
     (không phải ai ít điểm hơn thắng); nguồn không chỉ định ai đi trước —
     quy tắc cũ chưa được gắn nhãn quy ước.
  6. `co-ca-ngua.md`: bản gốc chỉ quy định đường về là ô an toàn (ô tô màu
     là biến thể); thiếu luật tung 6 ba lần liên tiếp thì mất lượt.
- **Không sai:** `co-dam.md`, `co-caro.md` khớp 100% với nguồn; 57/64 câu
  hỏi giữ nguyên, 7 câu được sửa theo luật mới (q002, q010, q016, q017,
  q039, q044, q046).
- **Cách phòng tái diễn:** mọi quy ước không có trong nguồn phải gắn nhãn
  "quy ước của sản phẩm" ngay trong tài liệu; `LICENSES.md` ghi ngày đối
  chiếu nội dung nguồn; script validate chạy lại toàn bộ trước mỗi commit.
- **Bài học:** phần rủi ro "bịa" lớn nhất của dự án không phải câu trả lời
  LLM mà là tài liệu luật do AI soạn từ kiến thức chung — phải đối chiếu
  nguồn thật trước khi dùng làm corpus RAG.
- **Thời gian:** với AI khoảng 50 phút; tự làm thủ công (đọc 8 bài, so từng
  mục, sửa 6 file) ước tính 3–4 giờ.
### 2026-11-07 — thành viên 4 — dựng frontend học luật / hỏi đáp / quản trị (MSW)

- **Tool/model:** ZCode (agent GLM).
- **Task:** bootstrap frontend (Vite + React + TypeScript + Tailwind v4 +
  MSW) và hiện thực phần việc frontend của thành viên 4 theo khung 5.5:
  trang học luật, giao diện hỏi đáp luật có trích dẫn, trang quản trị — chạy
  song song backend bằng dữ liệu giả (khung mục 4). Thêm job frontend vào
  `.github/workflows/ci.yml` đối xứng job backend.
- **Prompt:** "Tiếp tục hoàn thiện toàn bộ phần việc của tôi và push".
- **Kết quả chấp nhận:** 3 trang (`/games/:id/learn`, `/games/:id/rules`,
  `/admin`) + lớp API đề xuất (`src/api/types.ts`) + MSW handlers cho 8
  endpoint + 13 test (Vitest + Testing Library); `data.json` sinh tự động từ
  `data/` bằng `src/mocks/generate.py`, không thêm dữ kiện ngoài tài liệu;
  typecheck/lint/build/test đều xanh.
- **Lỗi AI mắc phải / cách sửa:**
  1. Generator parse theo từng dòng làm bullet xuống dòng bị cắt, gán nhầm
     "players" — viết lại có bước gộp dòng tiếp nối.
  2. TypeScript: `RegExpExecArray` dùng `m[1]` chứ không có `.group()`;
     `ChatMessage` phải là union phân biệt để narrowing hoạt động.
  3. Test: thiếu `cleanup()` giữa các test gây trùng phần tử; bộ máy tìm
     kiếm chấm điểm mục cha gồm cả text mục con làm trích dẫn trỏ sai —
     sửa để mục cha chỉ chấm trên thân riêng, trích dẫn luôn trỏ mục cụ thể.
  4. npm 12 chặn postinstall (esbuild không cài được binary) — dùng
     `npm install-scripts approve` + `npm rebuild`.
  5. Chạy generator trên nhánh tách từ main khi `data/` còn trống → ra 0
     game; phải chạy trên nhánh có dữ liệu rồi commit artifact.
  6. Thiếu `public/mockServiceWorker.js` (phải chạy `npx msw init public/`)
     khiến `npm run dev` ra trang trắng — test không phát hiện vì dùng MSW
     node server; phát hiện khi demo bằng trình duyệt thật. Đã sửa + thêm
     fallback render khi worker mock lỗi.
- **Cần người review:** đề xuất hợp đồng API trong `src/api/types.ts` cần
  bạn 1–2 chính thức hóa vào `openapi.yaml` rồi cả nhóm duyệt; khung UI là
  placeholder chờ bạn 3 thay design system; mock trả lời bằng tìm từ khóa
  (không phải RAG thật) — hành vi `found:false` đã được test.
- **Thời gian:** với AI khoảng 1,5 giờ; tự làm ước tính 2 ngày.

### 2026-11-08 — thành viên 4 — soạn đặc tả Tác vụ so sánh 1

- **Tool/model:** ZCode (agent GLM).
- **Task:** soạn đặc tả dùng chung cho Tác vụ so sánh 1 (thẻ game + bộ lọc,
  khung mục 7) để thành viên 3 (Copilot agent mode) và thành viên 4
  (Cline/OpenCode + Gemini) làm độc lập trên cùng một văn bản.
- **Prompt:** "Kiểm tra phần nào tôi chưa làm" → "Có" (đồng ý soạn đặc tả).
- **Kết quả chấp nhận:** `docs/specs/task1-game-card-filter.md` — khóa dữ
  liệu vào `Game` type + mock 14 game thật, pin semantics từng bộ lọc
  (players/maxTime/weight/genres/q chuẩn hóa bỏ dấu), 11 test bắt buộc làm
  thước đo "tỷ lệ test đạt ngay lần đầu", template 8 chỉ số đo khớp khung
  mục 7, DoD và quy trình review chéo.
- **Cần người review:** thành viên 3 duyệt đặc tả trước khi cả hai bắt đầu;
  mọi thay đổi đặc tả sau khi bắt đầu phải áp dụng cho cả hai bên.
- **Thời gian:** với AI khoảng 20 phút; tự viết ước tính 1–1,5 giờ.

### 2026-11-08 — thành viên 4 — hoàn thiện phần "nếu còn thời gian" + tài liệu

- **Tool/model:** ZCode (agent GLM).
- **Task:** hiện thực nốt 2 mục "nếu còn thời gian" của khung 5.5 — chế độ
  dạy luật (stepper từng mục + quiz tự kiểm tra lấy từ `eval/questions.json`)
  và công cụ tính điểm/đếm lượt (localStorage); soạn trước kế hoạch thử
  nghiệm người dùng (`docs/testing/user-testing-plan.md`) và nguyên liệu
  chương AI agent phần thành viên 4 (`docs/report/04-ai-workflow-member4.md`).
- **Prompt:** "Kiểm tra còn làm được việc gì nữa trong phân công của tôi hãy làm".
- **Kết quả chấp nhận:** 18/18 test (thêm 5 test mới: teach 3, score 2);
  typecheck/lint/build xanh; xác minh trên trình duyệt thật (quiz chạy được
  end-to-end, nav "Công cụ" xuất hiện).
- **Lỗi AI mắc phải / cách sửa:**
  1. Quiz card dùng nút trùng tên "Xem đáp án" → test phải scope `within(card)`.
  2. RTL `getByText` chỉ khớp text node trực tiếp — "Đến lượt: Lan" tách span
     không khớp → gắn `aria-label` cho dòng lượt (tăng a11y đồng thời).
  3. `localStorage` leak giữa các test → `afterEach(clear)`.
  4. Checkout nhánh dữ liệu bằng `-f` làm mất generate.py chưa commit + ghi
     đè data.json (tracked trên nhánh frontend) — phải materialize dữ liệu
     bằng `git show` với đường dẫn tuyệt đối rồi chạy generator tại chỗ.
- **Thời gian:** với AI khoảng 1 giờ; tự làm ước tính 1 ngày.

## 2026-12-16 — Sửa Kệ game và tích hợp API Khám phá (Thành viên 3)

- Công cụ sử dụng là Codex. Yêu cầu là sửa ba lỗi Kệ game và tích hợp frontend
  với API hiện có trên nhánh riêng.
- Tách trạng thái tải kệ khỏi cảnh báo phiên. Chặn cập nhật khi kệ tài khoản tải
  thất bại, cho thử tải lại kệ và khôi phục IndexedDB khi API phiên gặp lỗi.
- Dùng hợp đồng OpenAPI chung cho kho game và gợi ý ở chế độ live. Kiểm tra
  thời điểm gửi consent, cấu trúc kết quả và lỗi hạn mức.
- Kiểm chứng bằng Vitest, Playwright và trình duyệt nối Express cục bộ. Lượt
  kiểm chứng kết nối thay nhà cung cấp LLM bằng phản hồi mô phỏng và đọc kho CSV
  thật. Chưa đo thời gian so với tự làm.

## 2026-12-16 — Xử lý npm audit của frontend trong PR #18

- Dùng Codex để truy nguyên lỗi CI, nâng Vitest lên 4.1.12 và cập nhật các
  dependency lint trong phạm vi major hiện tại.
- Giữ Vite PWA và Workbox ở phiên bản cũ. Ghi đè riêng glob của Workbox lên
  14.0.9 vì dải phiên bản Workbox khai báo chưa chứa bản vá.
- Giữ bước npm audit trong CI. So sánh lockfile trước và sau rồi kiểm tra lại
  với Node.js 22.

## 2026-12-17 — Bổ sung game từ bộ sưu tập ARATA

- Dùng Codex để rà 241 dòng, tìm ô số người chơi bị đổi kiểu ngày, kiểm tra
  trùng tên và chọn 15 game có trang nhà phát hành hoặc nhà phân phối truy cập được.
- Đối chiếu số người và thời lượng, giữ điểm khó tham khảo từ bảng, viết mô tả
  tiếng Việt và ghi từng dòng nguồn trong data/LICENSES.md.
- Sửa cách tách thể loại để backend đọc đúng dấu chấm phẩy trong kho và cập
  nhật dữ liệu MSW từ CSV. Kiểm tra lại bộ lọc và tính nhất quán của kho.
