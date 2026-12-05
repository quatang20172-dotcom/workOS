# B18 · Dịch vụ & gói

Mục tiêu: xem nhanh danh mục, mở đúng dịch vụ để sửa mà không dựng hàng trăm control brief.

```mermaid
flowchart LR
  A[Dịch vụ hoặc Gói SME] --> B[Giá & tùy chọn]
  B --> C[Form brief]
  B --> D[Xem trước]
  B --> E[Lưu qua action hiện có]
```

Wireframe: bảng Tên | Giá | Trạng thái | Câu hỏi | Lượt sửa → chi tiết có ba tab, nội dung, thanh lưu sticky khi thay đổi. Gói SME thêm thành phần và cọc 50%; kho có thanh tìm kiếm và một nút thêm.

Trạng thái: danh sách rỗng có hướng dẫn; gói rỗng có “Khởi tạo 3 gói SME”; lỗi lưu giữ nháp và hiển thị alert; đang lưu khóa thao tác; không thay đổi ẩn thanh lưu. Giá tối thiểu 100.000đ theo action, không đổi quy tắc backend. Cọc dịch vụ đọc từ cài đặt chung.

Dùng link thật cho tab/chi tiết, label cho input, bảng có tiêu đề cột, aria-current cho tab, role alert/status cho kết quả. Key brief nằm trong disclosure “Nâng cao”. Preview dùng BriefFields và QuoteLines hiện có; không tạo báo giá thật.
