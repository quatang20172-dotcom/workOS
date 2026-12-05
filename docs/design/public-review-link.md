# B29 — Duyệt qua link

Khách mở bản nháp và gửi quyết định trên điện thoại, không cần tài khoản.

```mermaid
flowchart TD
  A[Nhận link] --> B{Kiểm chữ ký, hạn và vòng}
  B -->|Không hợp lệ| C[Thông báo không kèm dữ liệu]
  B -->|Hợp lệ| D[Xem ảnh / video / PDF]
  D --> E[Nhập tên, ghim vị trí hoặc timecode và góp ý]
  E --> F[Duyệt / Yêu cầu sửa]
  F --> G[Xác nhận đã gửi, xóa nội dung bản nháp khỏi màn hình]
```

Wireframe 360px: tiêu đề → tên khách → chọn tệp → preview toàn chiều rộng → vị trí/timecode → nội dung góp ý → danh sách nháp. Dưới cùng cố định: “Duyệt” / “Yêu cầu sửa (1 lượt)”. Góp ý và quyết định được gửi cùng một thao tác; không có nút bình luận độc lập.

Loading: “Đang kiểm tra link…”. Empty: “Chưa có tệp xem trước.” Error: thông báo hết hạn / thu hồi / đã duyệt; không hiện job, tài chính, thông tin khách hàng hay tệp gốc. Thành công: “Đã gửi quyết định qua link duyệt.”

Tất cả nút ít nhất 44px; label cho input; lỗi role=alert; trạng thái role=status; ảnh có alt; video có controls và playsInline; PDF dùng iframe có title và trường nhập trang/vị trí; có thể nhập tọa độ bằng bàn phím. Nút dưới cùng có khoảng đệm safe-area; nội dung có padding-bottom chống che khuất. Link chia sẻ có thể chuyển tiếp: ai giữ link đều xem/duyệt được đến khi thu hồi, thay thế hoặc hết hạn 7 ngày. Tên khách tự khai, không xác minh danh tính.
