# data/ — kho dữ liệu game và tài liệu luật

Thư mục này do trưởng dữ liệu (thành viên 4) điều phối. Mọi thay đổi dữ liệu
phải đi kèm dòng tương ứng trong `LICENSES.md` trong **cùng một pull request**.

## games.csv

Mỗi thành viên nhập 10–15 game (tổng kho mục tiêu 40–60 game).

| Cột | Kiểu | Quy tắc |
|---|---|---|
| `id` | slug | chữ thường ASCII, gạch ngang, duy nhất toàn kho (vd: `ti-len`, `co-tuong`) |
| `name` | text | tên hiển thị, có thể có dấu tiếng Việt |
| `players_min`, `players_max` | số | số người chơi hỗ trợ chính thức |
| `play_time_min`, `play_time_max` | số phút | thời lượng một ván thông thường |
| `weight` | số 1.0–5.0 | độ khó theo thang BoardGameGeek (1 nhẹ, 5 nặng), một chữ số thập phân |
| `genres` | danh sách | phân tách bằng `;` (dùng `;` thay vì `,` để CSV không cần escape), chỉ dùng từ vựng bên dưới |
| `description` | text | 1–2 câu tiếng Việt, đặt trong ngoặc kép |
| `source_url` | URL | nguồn dữ kiện, phải kiểm tra HTTP 200 trước khi nhập |

Từ vựng `genres` dùng chung (chỉ chọn trong danh sách này):
`abstract`, `card`, `dice`, `tiles`, `family`, `children`, `party`, `co-op`,
`strategy`, `trivia`, `bluffing`, `deduction`, `dexterity`, `word`.

**Quan trọng:** Không sao chép hoặc diễn đạt quá sát luật từ rulebook thương
mại. Tài liệu hướng dẫn do nhóm tự viết chỉ được thêm khi quyền phân phối của
chính tài liệu đã được xác nhận và ghi trong `LICENSES.md`; xác nhận quyền
không đồng nghĩa nội dung luật đã được kiểm chứng. Nếu bản luật chưa được đối
chiếu, phải ghi rõ đó là tài liệu do nhóm cung cấp và không được trình bày như
luật chính thức đã xác minh.

## rules/ — bộ luật cho hỏi đáp RAG

- Mỗi game một file Markdown tên `<id>.md` khớp với ID trong catalog game đang
  dùng (vd: `rules/ti-len.md`); ghi nguồn và căn cứ quyền tương ứng trong
  `LICENSES.md`.
- Không có quyền mặc định cho mọi game: chỉ thêm tài liệu khi có căn cứ quyền
  phân phối cụ thể. Ghi rõ tình trạng kiểm chứng trong `LICENSES.md`.
- 50 file tách từ master do người dùng cung cấp khớp ID với catalog PostgreSQL
  tại thời điểm kiểm tra 2026-12-19. Theo yêu cầu của người dùng, chúng được
  ingest dù chưa đối chiếu nguồn luật độc lập. URL trong catalog là URL metadata
  game, không phải bằng chứng kiểm chứng nội dung luật.
- Công cụ ingest lấy game đã publish từ PostgreSQL và kiểm tra URL catalog
  trong `LICENSES.md`; `games.csv` vẫn là dữ liệu seed/import, không phải
  catalog runtime cho ingest.
- Dùng heading đánh số ở cấp `##` và `###` (vd. `## 4. Luật chơi`,
  `### 4.1 Lượt chơi`). Heading cấp sâu hơn hoặc không có số mục bị từ chối
  khi ingest để không tạo citation mơ hồ. Nội dung trước mục đầu tiên không
  được xem là bằng chứng.
- Có thể thêm mục `## 8. Hỏi đáp nhanh` với các câu hỏi `### 8.1 ...`,
  `### 8.2 ...`; mỗi câu trả lời phải chỉ tóm tắt luật đã có trong cùng tài
  liệu, không thêm dữ kiện chưa kiểm chứng.
- Citation cho Markdown dùng **số mục** làm anchor (`section`), kèm tiêu đề
  heading (`sectionTitle`); `page` là `null` vì tài liệu không có số trang gốc.
  Giữ anchor tương ứng trong `eval/questions.json`.
