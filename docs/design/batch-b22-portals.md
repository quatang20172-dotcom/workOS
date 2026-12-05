# B22 · Cổng phụ và landing

Mục tiêu: người dùng nhận ra đúng cổng, đăng nhập bằng quyền server cấp và đặt việc sau khi tạo tài khoản.

```mermaid
flowchart LR
  Landing -->|Đặt việc| Register[Đăng ký khách hàng]
  Register --> Onboarding[Thông tin và kênh liên hệ]
  Onboarding -->|Hoàn tất hoặc bỏ qua| Order[Đặt việc]
  Portal[Cổng phụ] --> Login[Đăng nhập]
  Login --> Role[Đích theo vai trò server]
```

Wireframe: Login = thương hiệu → một H1 theo cổng → mô tả → form → Quên mật khẩu? → details “Đăng nhập cổng khác ▾”. Đối tác có giới thiệu ứng tuyển/giao bài/thanh toán; sau đăng nhập dùng HubPage với Việc đang mở · Việc của tôi · Thanh toán, hồ sơ là link riêng. Nhân viên shop chưa đăng nhập thấy Login, đã đăng nhập mới đọc membership.

Landing: Hero → Cách làm việc → Gói trọn gói (chỉ gói active) → Duyệt bởi người → Bảng giá dịch vụ → CTA Đặt việc. Không thêm khối khi kho gói trống; link tài nguyên ẩn nếu kho trống hoặc lỗi tải.

Trạng thái: kho tài nguyên có Đang tải, lỗi kèm Thử tải lại và rỗng “Tài nguyên mới đang được chuẩn bị. Bạn hãy quay lại sau nhé.”, không nhắc quản trị. Artwork là SVG minh họa, không phải tệp giao thật; dịch vụ/phiên bản không hợp lệ hiện Chưa có hình minh họa.

Accessibility: một H1 mỗi login, label cho input, details/summary dùng bàn phím, alert cho lỗi, status cho trạng thái trống, SVG có role img và nhãn tiếng Việt. Dùng Btn, Empty, HubPage và token Tailwind sẵn có.
