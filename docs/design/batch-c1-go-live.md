# C1 — Không để người dùng mắc kẹt giữa các bước

Giữ bố cục và token hiện có. Trên 360px, thông báo và hành động kế tiếp nằm trong cùng khối.

```mermaid
flowchart LR
  A[Đặt việc] --> B[Báo giá] --> C[Đơn và cọc] --> D[Studio sản xuất và QC]
  D --> E[Khách duyệt] --> F[Thanh toán đủ và mở tệp]
  C --> G[Chat với Studio nếu chưa có cách thanh toán]
```

- Báo giá: `[Tóm tắt] → [Phương thức khả dụng] → [Chấp nhận]`. Hết hạn: báo giá lại. Đã tạo đơn nhưng chưa trả được: mở đơn hoặc giao dịch hiện hữu.
- Giao dịch: `[Trạng thái] → [Credit nếu đủ] → [Chuyển khoản nếu có thông tin thật]`. Hết hạn: không hiện hướng dẫn chuyển vào mã cũ. Chưa có cách trả: “Bạn có thể nhắn Studio để được hướng dẫn”.
- Khi tải: báo tiến độ thay cho “không tìm thấy”. Khi lỗi đọc: nút thử lại. Khi lưu lỗi: giữ dữ liệu nhập. Khi không có gói: dẫn về đặt việc hoặc chat.
- Quản trị: ghi rõ kênh nào chưa được cấu hình và không đặt hành động gửi thử cho kênh đó.
- Dùng nút và liên kết thật với focus hiển thị, `role="alert"` cho lỗi và `role="status"` cho tiến độ.
