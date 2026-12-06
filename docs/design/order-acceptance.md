# Biên bản nghiệm thu điện tử

Khách và nhân sự cần lưu bằng chứng duyệt đúng phiên bản; người nhận bản in chỉ cần kiểm tra mã, không cần đăng nhập hay xem dữ liệu riêng tư.

```mermaid
flowchart LR
  A[Khách duyệt phiên bản hiện hành] --> B[Chốt biên bản của vòng]
  B --> C[Chi tiết đơn: Biên bản nghiệm thu]
  C --> D[In hoặc lưu PDF]
  D --> E[Kiểm tra mã SHA-256]
  E --> F[Hợp lệ hoặc không hợp lệ]
```

- Chi tiết đơn khách / việc của Studio: mục «Biên bản nghiệm thu», danh sách vòng đã duyệt; mỗi dòng có nút «Mở bản in». Không có biên bản thì hiện «Chưa có biên bản nghiệm thu điện tử.».
- Bản in A4: tên Studio và mã số thuế nếu có → tiêu đề/mã đơn → các bên/phạm vi → bảng tệp/phiên bản → bằng chứng duyệt → chân trang mã SHA-256 và link kiểm tra. Nền trắng, chữ đen, tiêu đề serif và nội dung sans-serif. Không in nút điều hướng.
- «In / Lưu PDF» mở hộp thoại in. Người dùng chọn «Lưu dưới dạng PDF». Không tải tệp gốc qua biên bản.
- Trang công khai: h1 «Kiểm tra biên bản nghiệm thu», một trạng thái «Mã hợp lệ» / «Mã không hợp lệ», và giới hạn kiểm tra: mã không xác nhận nội dung của tệp PDF đã bị chỉnh sửa. Không hiển thị mã đơn, tệp, người duyệt hay IP.
- Trạng thái tải/lỗi có thông báo bằng chữ (`role=status`/`alert`), có nút thử lại. Dùng nút/link chuẩn, focus nhìn thấy, bố cục một cột và mã xuống dòng được ở 360 px.
