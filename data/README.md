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

**Quan trọng:** game thương mại chỉ được lưu metadata dạng dữ kiện (số người,
thời lượng, độ khó, thể loại). Không chép luật game thương mại vào repo —
xem `LICENSES.md`. Chỉ game dân gian / public domain / giấy phép mở mới được
soạn bộ luật đầy đủ.

## rules/ — bộ luật cho hỏi đáp RAG

- Mỗi game một file Markdown tên `<id>.md` khớp với `id` trong `games.csv`
  (vd: `rules/ti-len.md`).
- Chỉ soạn cho 8–10 game trong danh sách được phép dùng ở `LICENSES.md`.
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
