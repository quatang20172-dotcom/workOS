# Kế hoạch Triển khai Lần lượt — WorkOS / AI Studio (Self-Hosted Production)

> [!NOTE]
> **Giai đoạn 1** (Sửa lỗi logic cốt lõi, thanh toán cọc bằng Credit, đồng bộ Nhãn/Ghi chú khách hàng, form Q&A đơn hàng, AI Gateway fallback & `.env.example`) đã **hoàn thành 100%** với 25/25 test suites passed và build production sạch sẽ.

Dưới đây là lộ trình triển khai **lần lượt từng bước** tiếp theo để đưa dự án chạy thực tế trên hạ tầng tự host (VPS / Docker / Supabase riêng).

---

## Bước 1: Chuẩn hóa Hạ tầng Self-Hosting & Database Migration
Mục tiêu: Đảm bảo bất kỳ máy chủ VPS hoặc môi trường Docker nào cũng có thể khởi tạo database và chạy ứng dụng chỉ với một vài lệnh.

1. **Cập nhật cấu hình Migration ([drizzle.config.ts](file:///e:/2026/Project/workOS/drizzle.config.ts))**:
   - Hỗ trợ `process.env.DATABASE_URL || process.env.LOVABLE_DB_MIGRATION_URL`.
   - Bổ sung script `db:migrate` trong [package.json](file:///e:/2026/Project/workOS/package.json) để chạy tuần tự các file SQL trong `drizzle/migrations/*.sql` lên Postgres/Supabase tự host (dùng package `postgres` đã có sẵn trong `devDependencies`).
2. **Đóng gói Docker & Node Production Server**:
   - Tạo `Dockerfile` (multi-stage build với `oven/bun` hoặc `node:22-alpine`), biên dịch Nitro SSR (`.output/server/index.mjs`) và phục vụ trên port cấu hình.
   - Tạo `docker-compose.yml` mẫu để chạy ứng dụng kèm biến môi trường từ `.env`.
   - Bổ sung endpoint kiểm tra sức khỏe dịch vụ (`/api/health`) phục vụ Docker/Nginx/Cloudflare healthcheck.
3. **Kiểm chứng**: Build Docker image / chạy thử server production local và kiểm tra kết nối DB + `/api/health`.

---

## Bước 2: Tích hợp VietQR Chuẩn Napas & Webhook Thanh toán Tự động (SePay / payOS)
Mục tiêu: Khách hàng quét mã QR thật trên màn hình thanh toán và hệ thống tự động gạch nợ, kích hoạt đơn hàng / cộng Credit mà không cần kế toán duyệt tay.

1. **Hiển thị mã QR VietQR thật tại [Payment.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/client/Payment.tsx)**:
   - Thay thế icon thẻ tĩnh bằng ảnh mã QR VietQR động dựa trên `StudioSettings` (`bankName`, `bankAccount`, `accountName`), số tiền (`p.amount`) và nội dung chuyển khoản (`p.ref`).
   - Hỗ trợ nút tải ảnh QR và giữ nguyên cơ chế polling 5 giây tự động cập nhật trạng thái khi thanh toán thành công.
2. **Xây dựng Webhook Endpoint (`/api/webhooks/payment`)**:
   - Xác thực Bearer/API Key từ cấu hình biến môi trường (`PAYMENT_WEBHOOK_SECRET` hoặc `SEPAY_API_KEY` / `PAYOS_CHECKSUM_KEY`).
   - Trích xuất mã giao dịch (`p.ref`) từ nội dung chuyển khoản, đối chiếu số tiền (`transferAmount >= p.amount`) và trạng thái `pending`.
   - Gọi hàm settle chuẩn server để đánh dấu `paid`, kích hoạt đơn hàng (`active`), hoặc cộng credit / kích hoạt gói / mở khóa tài nguyên số.
   - Đảm bảo tính **idempotent** (chống xử lý trùng lặp nếu webhook gửi lại nhiều lần).
3. **Kiểm chứng**: Viết unit test cho logic parser nội dung chuyển khoản, xác thực chữ ký webhook, và test kịch bản settle idempotent.

---

## Bước 3: Dọn dẹp Mã nguồn & Nghiệm thu Toàn diện
Mục tiêu: Làm sạch codebase, loại bỏ cảnh báo build và kiểm tra toàn bộ luồng nghiệp vụ trước khi bàn giao vận hành.

1. **Dọn dẹp màn hình prototype cũ & cảnh báo build**:
   - Kiểm tra và xóa (hoặc tách lưu trữ) các màn hình prototype cũ không còn được mount trong [App.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/App.tsx) nếu không còn tham chiếu.
   - Kiểm tra cảnh báo `createServerFn().inputValidator()` trong [rpc.functions.ts](file:///e:/2026/Project/workOS/src/workos/rpc.functions.ts) nếu cần nâng cấp sang `.validator()`.
2. **Cập nhật tài liệu vận hành (`README.md` / `DEPLOY.md`)**:
   - Hướng dẫn chi tiết từng bước: chuẩn bị `.env`, chạy `bun run db:migrate`, tạo tài khoản Admin đầu tiên, cấu hình AI Key, cấu hình Bank/VietQR trong Studio Settings, và gắn link Webhook lên SePay/payOS.
3. **Chạy kiểm thử cuối cùng**:
   - Chạy `bun run lint`, `bun run test`, và `bun run build` đảm bảo 100% pass.

---

### Đề xuất thứ tự thực hiện
Anh có thể nhấn **Proceed** (hoặc nhắn lại) để em bắt đầu triển khai ngay **Bước 1 (Hạ tầng Self-Host & Database Migration)**, sau đó làm lần lượt tới **Bước 2** và **Bước 3**. Nếu anh muốn ưu tiên Bước 2 trước hoặc dùng nhà cung cấp webhook cụ thể (SePay hay payOS), anh báo em điều chỉnh nhé!
