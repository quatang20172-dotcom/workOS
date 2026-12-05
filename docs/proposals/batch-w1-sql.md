# W1 — Dữ liệu stage thương mại (đề xuất, chưa áp dụng)

Không có SQL/migration được thêm hoặc sửa trong W1. Các mẫu và luật dùng JSON
workflow hiện hữu; không cần bảng hay collection mới.

Hai giới hạn của hợp đồng hiện tại:

- Quotes chỉ có sent/accepted/expired/rejected, tạo báo giá là sent ngay. Không có
  báo giá nháp/yêu cầu thương mại riêng để đưa vào “Yêu cầu mới”. Cột vẫn hiện
  số 0, UI giải thích; không đếm hội thoại hay việc qua chat thành giao dịch giả.
- Orders không lưu thời điểm đổi stage thương mại. `updatedAt` có thể thay đổi
  vì sửa brief, thanh toán hoặc ghi chú. Badge ≈ ghi rõ mốc cập nhật gần nhất,
  không khẳng định là số ngày trong stage. Mốc bắt đầu workflow step là thật.

Nếu cần tuổi stage chính xác, đề nghị chủ schema bổ sung lịch sử chuyển stage
trong JSON order/quote hiện có (stage, enteredAt, source transition ID), ghi ở
các action nghiệp vụ tương ứng và bảo vệ replay/concurrency. Dữ liệu cũ không
backfill bằng timestamp suy đoán. Nếu nền tảng yêu cầu SQL whitelist/CAS cho
hợp đồng mới, Hark/Lovable chuẩn bị migration riêng sau khi được chấp thuận.

Nếu cần yêu cầu trước báo giá, đề nghị duyệt lifecycle draft của Quotes trước;
không thêm status vào collection bằng patch W1. UI hiện không tạo dữ liệu nháp.
