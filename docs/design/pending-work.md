# B6 · Cần bạn xử lý

Mục tiêu: khách và nhân sự thấy một danh sách việc chờ theo quyền, mở màn xử lý hiện có.

```mermaid
flowchart LR
  Menu[Badge việc chờ] --> Inbox[Hộp thư / Tài khoản]
  Inbox --> Filter[Lọc loại / Của tôi]
  Filter --> Existing[Q&A / Vòng duyệt / Công cụ / Công việc]
  Existing --> Refresh[Tải lại danh sách dẫn xuất]
```

Wireframe 360px: tiêu đề + Làm mới; bộ chọn loại; checkbox Của tôi; danh sách thẻ dọc với loại, mã đơn/khách, người phụ trách, tuổi chờ, hạn và link Mở xử lý. Không đặt nút duyệt thứ hai trong Inbox.

Trạng thái: Đang tải…, Không có việc cần xử lý, lỗi có role=alert và nút Thử lại. Refresh khi quay lại cửa sổ và mỗi 30 giây; không giữ nội dung khi lỗi quyền. Dùng nhãn form, liên kết bàn phím, break-words và Tailwind tokens hiện có. Của tôi chỉ gồm mục có người chịu trách nhiệm khớp tài khoản; việc chưa giao vẫn ở Tất cả.

Danh sách không chứa arguments, output hay lỗi runtime. Công cụ mở màn agent có quyền agents.manage; Q&A mở đơn; vòng duyệt mở màn sửa/duyệt; job mở hội thoại tương ứng. Không gửi thông báo bên ngoài.
