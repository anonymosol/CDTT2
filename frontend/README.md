# Boardgame Advisor — Frontend

Ứng dụng React + TypeScript + Vite + Tailwind cho khám phá game, học luật và
quản lý kệ.
Hướng dẫn học theo mã nguồn: [`../docs/FRONTEND_GUIDE.md`](../docs/FRONTEND_GUIDE.md).
Thiết kế: [`../docs/DESIGN.md`](../docs/DESIGN.md).

## Chạy trên Windows

Yêu cầu Node.js >= 22.12 cùng npm, Git và trình duyệt hiện đại.
Mở terminal ở thư mục `frontend`:

```powershell
npm ci
npm run dev
```

Mở http://127.0.0.1:5173/games. Lệnh dev mặc định bật MSW: không cần backend,
database hay API key để trải nghiệm. Game và gợi ý là dữ liệu mẫu có nhãn rõ ràng.
Không đăng nhập bằng thông tin cá nhân thật trong bản mô phỏng.

Nếu npm chưa có trên máy, cài Node.js kèm npm rồi mở lại terminal VS Code.
Môi trường agent dùng Node và npm tạm bên ngoài repo; đường dẫn riêng đó không
phải điều kiện để thành viên khác chạy dự án.

## Chuyển sang backend thật

Tạo `frontend/.env.local`:

```dotenv
VITE_API_MODE=live
VITE_API_BASE_URL=
```

Khởi động lại Vite. `/api` được proxy đến http://localhost:3000 trong dev.
Ở chế độ live, `/games/:gameId/rules` gọi `POST /api/rules/ask` theo hợp đồng
ở `../docs/openapi.yaml`; các luồng còn lại vẫn có thể cần mock hoặc endpoint
backend riêng.
`frontend/openapi.discovery.yaml` tham chiếu schema Game trong `docs/openapi.yaml`
và mô tả các API của bản thử MSW để nhóm backend duyệt.
Nếu gọi backend ở origin khác, đặt `VITE_API_BASE_URL` và cấu hình cookie/CORS,
CSRF phía backend đúng với môi trường. Không đặt khóa LLM vào biến `VITE_*`.
Trang hỏi luật yêu cầu người dùng đồng ý trước khi gửi câu hỏi đến nhà cung cấp
AI. Câu trả lời hiển thị mục, đoạn trích và liên kết nguồn; nếu tài liệu không
đủ bằng chứng, trang hiển thị trạng thái không tìm thấy thay vì tự tạo đáp án.
Gợi ý tự nhiên ở chế độ live cũng yêu cầu consent và dùng API backend; game đã
chơi/không thích được lọc trong trình duyệt, không gửi danh sách ID lên AI.
Mục Hỏi đáp luật bắt đầu tại `/rules`: người dùng mô tả nhu cầu, xem game được
gợi ý rồi chọn “Hỏi luật game này”. Đường dẫn `/games/:gameId/rules` vẫn dùng
được khi đã chọn game từ trang học luật hoặc trang khác.

## Các luồng đã triển khai

- `/games`: tìm kiếm không dấu, lọc số người/thời gian/độ khó/thể loại,
  phân trang, giữ bộ lọc trên URL, loading/empty/error và retry.
- Thẻ game có bốn nút trạng thái độc lập và chọn sao. `/games/:id` hiển thị
  chi tiết, trạng thái, điểm và ghi chú.
- `/recommend`: nhập câu tự nhiên, kết quả và lý do; loại game không thích,
  tùy chọn loại game đã chơi; trường hợp rỗng/lỗi/429 và timeout.
- `/library`: kệ cá nhân, lọc nhãn, thống kê, chỉnh sửa; khách lưu IndexedDB.
- `/onboarding`: chọn game đã chơi, chấm điểm hoặc bỏ qua.
- `/login`, `/register`: giao diện tài khoản và hộp thoại gộp kệ. MSW mô phỏng phiên của tab.
- `/games/:gameId/rules`: dùng RAG backend ở chế độ live; demo vẫn dùng tìm kiếm
  từ khóa MSW. Feedback báo sai vẫn cần endpoint backend riêng.
- `/rules`: tìm game bằng mô tả tự nhiên rồi chọn game để mở hỏi đáp luật;
  chế độ live yêu cầu consent trước khi gửi mô tả đến AI.

## Kiểm chứng

```powershell
npm run api:generate
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Kiểu cho API công khai được sinh từ hợp đồng chung trong docs/openapi.yaml. Kiểu cho MSW và các API tài khoản dự thảo được sinh từ frontend/openapi.discovery.yaml. Zod kiểm tra phản hồi ở thời điểm chạy.
Playwright chạy các tình huống trên desktop và viewport di động Chromium.
Đây là mô phỏng viewport, chưa thay thế kiểm tra trên điện thoại thật/Safari.

## Build, preview và PWA

```powershell
npm run build
npm run preview
```

Build mặc định là live (trừ khi bạn đặt `VITE_API_MODE=demo` trong môi trường).
Service worker chỉ lưu tài nguyên ứng dụng; không cache API hay dữ liệu cá nhân.
Gợi ý qua dịch vụ vẫn cần mạng. Manifest/icon có sẵn, có thông báo cập nhật.
Hosting SPA cần rewrite các đường dẫn giao diện về `index.html`, trừ `/api`.
HTTPS cần thiết khi triển khai PWA ngoài localhost.

Muốn preview dữ liệu mẫu thay vì backend:

```powershell
npm run build:demo
npm run preview
```

Build demo dùng MSW và tắt service worker PWA để tránh hai worker cùng scope.
Khi đổi giữa demo và live, DevTools → Application → Service Workers → Unregister
worker cũ nếu trình duyệt còn dùng nó. Không xóa IndexedDB nếu muốn giữ kệ khách.

## Thử lỗi khi phát triển

Trong Console trình duyệt của bản demo:

```javascript
sessionStorage.setItem('bga-demo-scenario', 'error'); // lỗi 503
sessionStorage.setItem('bga-demo-scenario', 'rate-limit'); // lỗi 429
sessionStorage.setItem('bga-demo-scenario', 'empty'); // danh sách rỗng
sessionStorage.setItem('bga-demo-scenario', 'slow'); // phản hồi chậm
sessionStorage.removeItem('bga-demo-scenario'); // bình thường
```

Sau đó tải lại trang hoặc bấm thử lại. Các điều khiển này chỉ là công cụ QA,
không xuất hiện trong luồng người dùng.

## Dữ liệu và artwork

12 game hư cấu được biên soạn tại `src/mocks/catalog.ts`. Hình SVG do mã nguồn
`scripts/generate-art.mjs` tự tạo; không sao chép hình hộp game thương mại.
Chạy `node scripts/generate-art.mjs` để tạo lại SVG. Icon PNG PWA là hình xúc xắc
gốc của bản demo. Nguồn các fixture và hình minh họa được ghi trong `docs/DESIGN.md`.

## Giới hạn cần phối hợp

- Backend hiện hỗ trợ health, catalog, recommendations và rules Q&A theo
  `docs/openapi.yaml`. Các endpoint bổ sung cho chi tiết game, tài khoản, kệ,
  học/dạy luật, feedback và admin vẫn là đề xuất hoặc mock; cần được nhóm duyệt
  trong hợp đồng chung và triển khai backend trước khi dùng ở chế độ live.
- Đăng nhập Google trả thông báo chưa khả dụng trong mock; cần OAuth ở backend.
- Không có LLM thật, dữ liệu game thương mại, khảo sát người dùng hoặc số liệu
  so sánh Copilot với công cụ khác trong kết quả này.
- Chưa push/merge hoặc triển khai website công khai. Review thay đổi API bằng PR.
## Học luật, dạy luật, hỏi đáp và quản trị

Phần frontend của thành viên 4 (học luật, dạy luật, hỏi đáp luật, công cụ,
quản trị), chạy song song với backend bằng dữ liệu giả MSW — đúng nguyên tắc
"frontend dùng dữ liệu giả, không chờ backend" của khung sườn mục 4.

## Chạy

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 — tự bật MSW mock
npm test           # Vitest + Testing Library (dùng MSW node server)
npm run lint && npm run typecheck && npm run build
```

Tắt mock để gọi backend thật (vite proxy `/api` → `localhost:3000`):

```dotenv
VITE_API_MODE=live
```

Đặt biến trong `frontend/.env.local` như trên rồi khởi động lại Vite.

## Trang hiện có (phần việc thành viên 4, khung 5.5)

| Đường dẫn | Tính năng |
|---|---|
| `/games/:id/learn` | Học luật: tóm tắt 5 phút, checklist bày bàn (lọc theo số người), bảng thuật ngữ |
| `/games/:id/teach` | Chế độ dạy luật: hướng dẫn từng mục có thanh tiến độ, phần kiểm tra tự trả lời từ bộ câu hỏi đánh giá |
| `/games/:id/rules` | Hỏi đáp luật: khung chat, chip trích dẫn theo mục (bung đoạn trích), trạng thái không tìm thấy (`found:false`), nút Đúng/Báo sai |
| `/tools/score` | Công cụ tính điểm & đếm lượt: nhiều người chơi, +/- điểm, luân chuyển lượt, đếm vòng, lưu localStorage |
| `/admin` | Quản trị: form nhập game, nạp tài liệu luật, hàng đợi báo sai (GET/PATCH), thống kê câu hỏi hay gặp |

## Dữ liệu giả

- `src/mocks/data.json` — **sinh tự động** từ kho dữ liệu thật của repo:
  ```bash
  npm run generate:mocks   # cần data/games.csv + data/rules/ (nhánh dữ liệu đã merge)
  ```
  Script `src/mocks/generate.py` parse 10 bộ luật thành mục/tiêu đề/checklist/
  thuật ngữ/bước dạy luật; không thêm dữ kiện nào ngoài tài liệu.
- `src/mocks/search.ts` — bộ máy "RAG giả" (tìm từ khóa, chấm điểm, trích
  mục, trả `found:false`); là hàm thuần nên được test trực tiếp.
- `src/mocks/handlers.ts` — các endpoint mock: `/api/games`,
  `/api/games/:id/learn`, `/api/games/:id/teach`, `/api/rules/ask`,
  `/api/feedback`, `/api/admin/feedback` (GET/PATCH), `/api/admin/games`,
  `/api/admin/games/:id/rules`, `/api/admin/questions/stats`.

## Hợp đồng API — ĐỀ XUẤT chờ chốt

`src/api/types.ts` là đề xuất hợp đồng cho các endpoint phía trên (camelCase
khớp schema `Game` sẵn có của `docs/openapi.yaml`). Thành viên 1–2 chính
thức hóa vào `openapi.yaml` rồi cả nhóm duyệt; khi backend thật sẵn sàng chỉ
cần tắt MSW, client không đổi.

## App shell và thiết kế dùng chung

`src/App.tsx` định tuyến các luồng khám phá, học/dạy luật và quản trị;
`src/app/Layout.tsx` cung cấp khung điều hướng dùng chung. Giữ các luồng trong
một ứng dụng React và dùng chung cấu hình PWA, API client cùng design system.
