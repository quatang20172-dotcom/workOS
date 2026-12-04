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
