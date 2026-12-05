# Hồ sơ mọi vai trò

Mục tiêu: tự sửa thông tin cá nhân tại #/ho-so. Admin mở hồ sơ nhân sự ở chế độ chỉ đọc từ Team. Route tài khoản cũ tiếp tục hoạt động.

```mermaid
flowchart LR
  Header[Hồ sơ của tôi] --> Profile[Thông tin cá nhân]
  Profile --> Save[Lưu và xác thực server]
  Team[Nhân sự] --> Read[Admin xem chỉ đọc]
```

Wireframe: tiêu đề / tên + ảnh / thanh hoàn thiện + mục thiếu / SettingsLayout (cá nhân, bảo mật, thông báo, giao diện, doanh nghiệp hoặc nghề) / form / Lưu.

360px: điều hướng một cột của SettingsLayout, trường input rộng 100%, nút cao 44px. Desktop: sidebar + nội dung min-width 0. Loading “Đang tải hồ sơ…”, lỗi có nút thử lại; lưu lỗi giữ nguyên nháp. Thành công “Đã lưu hồ sơ”. Trường tùy chọn để trống không tạo dữ liệu giả.

Mọi input có label; tiến độ dùng progress; kết quả role=status, lỗi role=alert. Bảo mật dùng PasswordPage B13. Không hiện danh sách thiết bị khi backend chưa có API liệt kê phiên. Ngôn ngữ là tùy chọn lưu sẵn; giao diện hiện vẫn tiếng Việt. Giờ làm đọc cấu hình B31 dùng chung; sức chứa ghi đúng capacities[userId].
