# B2 · Thương hiệu

Khách quản lý nhiều thương hiệu, chọn bản đang hoạt động làm mặc định. Studio dùng cùng trình sửa trong hồ sơ khách; đơn chỉ hiển thị bản tóm tắt đã chốt.

```mermaid
flowchart LR
  A[Tài khoản / cuối onboarding] --> B[Danh sách thương hiệu]
  B --> C[Tạo / sửa]
  C --> D[Tải logo · màu · font · giọng văn · quy tắc]
  D --> E[Lưu nháp / hoạt động]
  E --> B
  B --> F[Đặt mặc định]
  F --> G[Báo giá mới]
  G --> H[Đơn giữ snapshot]
```

Wireframe:
- Tiêu đề “Thương hiệu”, nút “Tạo thương hiệu”.
- Danh sách tên, trạng thái, nhãn “Mặc định”, nút “Sửa”, “Đặt mặc định”, “Lưu trữ”.
- Trình sửa: tên, trạng thái, logo PNG/JPEG/WebP ≤ 2 MB, danh sách màu có preview, font, giọng văn, từ nên dùng/từ cấm, quy tắc, tài liệu tham khảo.
- Nút “Lưu thương hiệu”; lỗi giữ dữ liệu nhập, trạng thái “Đang lưu…”, xác nhận “Đã lưu”.
- Trống: “Bạn chưa có thương hiệu. Tạo bộ nhận diện đầu tiên.” Loading: “Đang tải thương hiệu…”. Lỗi có role alert và nút tải lại.

Dùng Btn/Page và token Tailwind hiện có. Mỗi input có label; chọn màu đi kèm mã hex bằng chữ, không chỉ dùng màu để truyền đạt trạng thái. Editor theo chiều dọc trên mobile. Studio có tab “Thông tin” / “Thương hiệu”; người chỉ có work.read xem dữ liệu, server chặn thao tác sửa.
