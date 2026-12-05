# B20 · Chi tiết khách hàng

Mục tiêu: nhân sự tìm khách bằng tên/email/SĐT kết hợp nhãn và gói, mở hồ sơ mà vẫn dùng được sidebar.

```mermaid
flowchart LR
  A[Danh sách và bộ lọc] --> B[Thông tin]
  B --> C[Đơn & báo giá]
  B --> D[Thương hiệu chỉ đọc]
  B --> E[Credit]
  E --> F[Xác nhận điều chỉnh theo quyền]
  B --> G[Trợ lý bán hàng nếu có]
```

Wireframe: Sidebar | Quay lại · Tên khách · Mở hội thoại · Đặt mật khẩu tạm (theo quyền)
Bên dưới: Thông tin / Đơn & báo giá / Thương hiệu / Credit / Trợ lý bán hàng.
Thông tin: liên hệ, email, SĐT, MST, kênh, nhãn thêm/xóa, ghi chú, Lưu nhãn & ghi chú.
Danh sách: ListToolbar [Tìm khách hàng] [Nhãn] [Gói] [Sắp xếp] [Xuất CSV].

Tab nằm trong hash để reload giữ tab; link cũ mặc định Thông tin. Không dùng overlay cho chi tiết.
Rỗng: “Không tìm thấy khách hàng”, “Chưa có đơn”, “Khách chưa tạo bộ nhận diện”.
Tải/lỗi trợ lý: trạng thái rõ ràng, nút thử lại; lỗi mutation giữ nội dung đang nhập.
Credit: xem sổ; chỉ customers.credit có nút điều chỉnh. Hộp xác nhận nêu khách, số tiền, lý do trước khi ghi.
Accessibility: nhãn cho bộ lọc và input, tab link có aria-current, vùng nội dung có nhãn, lỗi role=alert, trạng thái role=status; điều khiển dùng bàn phím và xuống dòng trên mobile.
