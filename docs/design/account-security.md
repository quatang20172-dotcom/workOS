# B13 · Tài khoản và bảo mật

Mục tiêu: khách/nhân sự đổi mật khẩu thật; admin cấp mật khẩu tạm; khách lấy dữ liệu và theo dõi yêu cầu xóa.

```mermaid
flowchart LR
  Login[Đăng nhập] --> Flag{Bắt buộc đổi?}
  Flag -->|Có| Password[Mật khẩu hiện tại + mật khẩu mới + xác nhận]
  Flag -->|Không| Account[Tài khoản]
  Account --> Export[Tải JSON + ghi nhận đã xuất]
  Account --> Confirm[Xác nhận yêu cầu xóa hai bước]
  Confirm --> Pending[Studio xử lý hoặc từ chối kèm lý do]
```

Wireframe: Tài khoản [Hồ sơ | Gói tháng | Mật khẩu]. Mật khẩu: ba input có label, nút Lưu, trạng thái đang lưu/lỗi/thành công. Footer nhân sự có Đổi mật khẩu. Admin: nút Đặt mật khẩu tạm → xác nhận → hộp hiển thị một lần, đóng để xóa khỏi state. Không lưu mật khẩu vào storage.

Dữ liệu: [Xuất dữ liệu] [Yêu cầu xóa tài khoản] → giải thích giữ chứng từ → nhập XÓA → gửi. Danh sách trạng thái mở/đã xử lý/từ chối và lý do; trống hiển thị chưa có yêu cầu. Inbox admin có loại Yêu cầu dữ liệu, nút xử lý và từ chối với lý do bắt buộc.

Quên mật khẩu: “Liên hệ Studio qua Zalo/email để được cấp mật khẩu tạm”. Chưa cấu hình liên hệ thì không hiển thị địa chỉ cụ thể, không tuyên bố gửi email.

Dùng Modal/Btn và token hiện hữu, label cho mọi input, role alert/status cho phản hồi; nút disabled khi chờ, input mật khẩu dùng autocomplete; có hủy ở cả hai bước xóa. Không tự động xóa dữ liệu.
