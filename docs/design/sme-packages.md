# B8 · Gói dịch vụ SME

Mục tiêu: khách so sánh đầu ra, giá, cọc, thời gian mục tiêu và lượt sửa trước khi gửi brief.

```mermaid
flowchart LR
  A[Gợi ý ngành và mục tiêu 7 ngày] --> B[Gói dịch vụ]
  B --> C[Chọn gói]
  C --> D[Brief gộp B3]
  D --> E[Xem lại]
  E --> F[Báo giá snapshot]
  F --> G[Đơn hàng và vòng sửa B4]
```

Wireframe 360px: tiêu đề → gợi ý → thẻ một cột (mô tả, dịch vụ thành phần, đầu ra, giá/cọc, ngày/lượt sửa, Chọn gói) → bảng so sánh cuộn ngang → form B3.
Admin dùng bảng giá hiện hữu: khởi tạo ba gói bằng nút có quyền, bật/tắt và sửa giá/lượt sửa. Không tự ghi khi mở trang.

Trạng thái: chưa khởi tạo/không có gói đang bán có lời nhắc liên hệ Studio; lưu hiển thị Đang lưu; lỗi dùng role=alert và giữ form. Nút có nhãn, focus bàn phím và vùng chạm tối thiểu 44px. Giá và trạng thái lấy từ server; không hứa doanh số. Thời gian là mục tiêu kể từ khi đủ cọc và brief.

## B16 · Đặt việc một trang

Luồng: chọn gói đang bán hoặc dịch vụ lẻ → brief B3/B8 → báo giá vừa tạo, có liên kết chi tiết. Stepper ba bước luôn hiển thị; chọn lại giữ ở bước chọn. Link `/app/dat-viec/<code>` chỉ chọn mã đang bán. Khi không có gói, chỉ hiển thị dịch vụ lẻ và liên kết Hỏi Trợ lý.

Wireframe mobile: tiêu đề → Stepper → thẻ gói (nếu có) → thẻ dịch vụ lẻ → Hỏi Trợ lý → brief hoặc xác nhận báo giá. Trợ lý dùng toàn chiều ngang, chào và ba gợi ý khi rỗng; chip Brief mở ngăn chi tiết có nút đóng. Hồ sơ dùng chung field giữa Tài khoản và onboarding hai bước; hoàn tất hoặc bỏ qua lưu cờ onboarding phía server. Dashboard ưu tiên việc chờ, hồ sơ thiếu và ba đơn đang chạy với tiến độ nhỏ.

Trạng thái lỗi giữ form; đang gửi khóa nút; danh mục rỗng có đường tới Trợ lý. Không tự khởi tạo gói hoặc gửi gợi ý chat khi bấm. Nhãn, trạng thái bước và các nút dùng được bằng bàn phím.
