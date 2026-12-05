# G1 — Pháp lý và quyền dữ liệu
Mục tiêu: khách đọc chính sách công khai, chủ động đồng ý trước tạo tài khoản và dùng quyền dữ liệu hiện hữu.

```mermaid
flowchart LR
  Landing --> Legal
  Signup --> Legal
  Signup --> Consent --> Account
  Account --> Export
  Account --> DeletionRequest --> AdminReview
```

Wireframe: logo / tiêu đề chính sách / cảnh báo bản mẫu / phiên bản / nội dung dạng văn bản / ba liên kết chính sách / về đăng nhập.
Form đăng ký: thông tin → checkbox “Tôi đồng ý điều khoản và xử lý dữ liệu” kèm liên kết → tạo tài khoản.
Cài đặt Studio: mục Pháp lý, phiên bản và ba textarea, lưu bằng thanh lưu hiện hữu.
Trạng thái: tải chính sách, lỗi có thử lại; không cho đăng ký khi chưa tải hoặc chưa đồng ý; phiên bản đổi yêu cầu tải lại.
Accessibility: label cho checkbox và textarea; lỗi role=alert; trạng thái role=status; liên kết bàn phím, giữ văn bản xuống dòng, không render HTML từ cấu hình.
Quyền dữ liệu dùng AccountData có xác nhận hai bước, không tự xóa. Tái sử dụng Tailwind tokens và component hiện có.
