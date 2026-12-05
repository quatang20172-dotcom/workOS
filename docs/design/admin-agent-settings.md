# B36 — Cài đặt quản trị và trợ lý

Mục tiêu: quản trị lưu độc lập từng nhóm; chọn trợ lý phù hợp dịch vụ/giai đoạn và đọc bằng chứng chạy thật.

Luồng: danh sách mục → sửa → kiểm lỗi tại trường → lưu → thời điểm lưu. Rời nháp cần xác nhận; khôi phục mặc định chỉ sửa nháp. Mobile 360px hiển thị danh sách trước, mở mục riêng; desktop menu trái.

```mermaid
flowchart LR
  Menu --> Section --> Draft --> Validate --> Save --> Audit
  Draft --> Leave{Rời trang?} --> Confirm
  Cards --> Detail --> Config
  Detail --> ConfirmRun --> RealRun --> History
  Detail --> Memory
  Detail --> Costs
```

Wireframe: `[menu trái] [mô tả | nhãn + giá trị + lỗi | Lưu | Khôi phục mặc định]`.
Trợ lý: `[lọc vai trò] [tên / vai trò / model / bật / lần chạy / chi phí / trùng vai trò]` → chi tiết với Cấu hình, Chạy thử, Lịch sử chạy, Bộ nhớ, Chi phí.

Trạng thái: Đang tải…, Không tải được — Thử lại, Chưa có lượt chạy, Chưa có chi phí xác nhận. Không coi cấu hình khóa là kết nối thành công. Chạy thử xác nhận có thể phát sinh phí và dùng runtime thật.

Accessibility: label gắn input, lỗi role alert, trạng thái role status, nút đủ cao mobile, văn bản dài ngắt dòng; không dùng màu làm tín hiệu duy nhất. Giữ quyền server, không xuất secret.
