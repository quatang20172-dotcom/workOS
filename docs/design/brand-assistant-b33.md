# B33 — Trợ lý thương hiệu cho đơn

Mục tiêu: người vận hành xem quy chuẩn đã chốt, kiểm bản nháp trước khi gửi và theo dõi chi phí thật.

```mermaid
flowchart LR
  A[Chi tiết việc] --> B[Xem Brand Kit đã chốt]
  B --> C[Chạy trợ lý AI]
  C --> D[Sổ lượt chạy theo đơn]
  C --> E[Kiểm tra thương hiệu]
  E --> F[Đọc cảnh báo và sửa nháp]
  F --> G[Duyệt hiện hữu]
```

Wireframe: Tổng quan → [Brand Kit tự đính kèm / Thiếu Brand Kit · Mở Brand Kit]
→ [Đã dùng X USD / trần Y USD · credit riêng] → [Sổ lượt chạy]
→ form AI hiện hữu. Tab Duyệt → [Bản nháp văn bản] [Kiểm tra thương hiệu]
→ vấn đề theo mức Cao / Cảnh báo / Cần người kiểm tra. Không vô hiệu hóa nút duyệt.

Dùng bản chốt lúc tạo đơn, không tự đổi thương hiệu của đơn cũ. Khi thiếu, mở Brand Kit khách trong modal hiện hữu và nhắc bản chốt không tự cập nhật. Thông tin bắt buộc khai báo trong Brand Kit bằng mục Nên với tiền tố “Bắt buộc:”; phần sau là cụm phải xuất hiện nguyên văn. Các quy tắc Nên/Không khác và giọng văn tự do cần người xác nhận; giọng trang trọng/chuyên nghiệp có cảnh báo tiếng lóng, giọng điềm tĩnh/nhẹ nhàng cảnh báo dấu chấm than dồn dập. Không tuyên bố đánh giá ngữ nghĩa toàn diện.

Loading có role=status, lỗi có role=alert và nút Thử lại. Thiếu kit vẫn kiểm được với cảnh báo thiếu quy chuẩn; nháp rỗng không gửi RPC. Textarea có label, nút dùng bàn phím, kết quả không chỉ phân biệt bằng màu. Dùng Btn/Modal và Tailwind token hiện hữu, không thêm route.
