# G2 · Email và khôi phục mật khẩu

Mục tiêu: admin kiểm tra cấu hình và gửi thử về chính tài khoản; người dùng đặt lại mật khẩu qua liên kết Supabase mà không lộ email có tồn tại hay không.

```mermaid
flowchart LR
  A[Quên mật khẩu?] --> B[Nhập email]
  B --> C[Thông báo trung tính]
  C --> D[Mở liên kết Supabase]
  D --> E[Đặt lại mật khẩu]
  E --> F[Đăng nhập lại]
```

Giữ giao diện sẵn có: modal email → trạng thái đang gửi / thông báo trung tính / lỗi mạng hoặc giới hạn; màn đặt lại có đang kiểm tra / liên kết hết hạn / form / thành công. Wireframe 360px: lề 16px, tiêu đề, nhãn mật khẩu mới, ô nhập, nhãn xác nhận, ô nhập, lỗi role=alert, nút “Lưu mật khẩu mới” rộng theo form. Ô nhập min-width:0, nút cao 44px trở lên, nhãn gắn input, autocomplete=new-password, trạng thái role=status. Không tạo màn hình hay route TanStack mới.

Outbox: “Email: Đã cấu hình”, chọn email mặc định, “Gửi thử” tới admin hiện tại. “Đã tiếp nhận” chỉ có nghĩa nhà cung cấp nhận yêu cầu. Lỗi vĩnh viễn hiện lý do và không có nút retry; lỗi tạm giữ backoff 1/2/4/8 phút, tổng tối đa 5 lần. Tôn trọng cấu hình kênh và tùy chọn người nhận khi thử.
