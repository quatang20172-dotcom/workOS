# B30 · Hàng đợi thông báo

Quản trị viên mở Cài đặt → Thông báo để chọn sự kiện/kênh, nhập ID mẫu ZNS,
lưu rồi gửi thử tới tài khoản của chính mình. Email thiếu khóa chỉ ghi hàng đợi;
ZNS mặc định tắt, chỉ cho phép mạng khi môi trường xác nhận OA đã được duyệt.

```mermaid
flowchart LR
  A[Đồng bộ sự kiện] --> B[Outbox chống trùng]
  B --> C{Đủ cấu hình?}
  C -->|Không| D[Chưa cấu hình]
  C -->|Có| E[Gửi / chờ gửi lại]
  E --> F[Thành công hoặc lỗi sau tối đa 5 lần]
```

Wireframe: [Sự kiện | Trong ứng dụng | Email | ZNS | ID mẫu] → [Lưu cấu hình]
→ [Kênh thử] [Gửi thử] → [Chỉ lỗi] [Đồng bộ & xử lý] → danh sách
[nội dung, kênh, trạng thái, số lần, lỗi, Gửi lại].

Có trạng thái Đang tải, Chưa có thông báo, Không tải được và Thử lại.
Mọi điều khiển có nhãn, nút vô hiệu trong khi ghi; thông báo lỗi dùng role=alert,
kết quả dùng role=status; danh sách và biểu mẫu co giãn trên mobile.
Thông báo trong ứng dụng hiện hữu vẫn hiển thị khi email chưa cấu hình.
