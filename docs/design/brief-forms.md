# B3 · Brief theo dịch vụ

Khách chọn dịch vụ, trả lời câu hỏi đang hiển thị, chọn Brand Kit và tải tư liệu riêng tư; xem lại trước khi gửi. Form cũ vẫn đọc từ text. Studio thêm/xóa/đổi thứ tự câu hỏi, đặt điều kiện và thử trực tiếp cùng renderer của khách.

```mermaid
flowchart LR
  Service[Chọn dịch vụ] --> Draft[Điền brief / khôi phục nháp]
  Draft --> Review[Xem lại]
  Review --> Draft
  Review --> Validate[Server kiểm tra lại]
  Validate --> Quote[Báo giá]
  Validate --> Error[Lỗi theo câu hỏi]
  Error --> Draft
```

Wireframe: Dịch vụ [select] → Thương hiệu [input] → Các câu hỏi [label/help/control/error] → Xem lại → Quay lại / Gửi yêu cầu. Studio: danh sách field [key, label, type, required, options, condition, lên/xuống/xóa] → Thêm câu hỏi → Xem trước → Lưu phiên bản mới.

Trạng thái: không có form dùng ô mô tả cũ; đang tải kit/tệp có thông báo; lỗi mạng giữ dữ liệu; lưu nháp theo user và dịch vụ trong trình duyệt, xóa sau khi gửi. Nháp có thể chứa thông tin khách nên chỉ lưu khi khách chủ động bật. Không lưu nội dung file hoặc signed URL. Nhãn tiếng Việt, lỗi có role alert, nút điều khiển có tên, thứ tự tab tự nhiên. Câu hỏi ẩn không bắt buộc và không gửi lên server.
