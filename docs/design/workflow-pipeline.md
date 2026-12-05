# W1 — Quy trình & Pipeline

Mục tiêu: bạn tìm thấy bán hàng, bước sản xuất và mẫu ngay trong Sản xuất.
Giữ token của studio (white, side, line, ink, accent, warn), font hiện có;
trục thị giác chính là chuỗi bước, không thêm bộ giao diện mới.

```mermaid
flowchart LR
  A[Sản xuất] --> B[Pipeline bán hàng]
  A --> C[Pipeline sản xuất]
  A --> D[Mẫu quy trình]
  B --> E[Chi tiết hiện có]
  C --> E
  C --> F[Xác nhận chuyển bước]
  D --> G[Tạo từ mẫu / sửa node]
  G --> H[Lưu phiên bản mới]
```

Desktop: bộ lọc → cột stage (số lượng, VND) → thẻ liên kết chi tiết.
360px: chip stage cuộn ngang → một cột thẻ; không thu nhỏ kanban.
Mẫu: danh sách mẫu → chuỗi node dọc → mở phần chỉnh sửa từng node;
Lên/Xuống, nhân bản, SLA, cổng duyệt, luật và ghi chú phiên bản.
Khách: stepper dùng tên theo loại bước, không dùng tên nội bộ.

Trạng thái: Đang tải…; lỗi có Tải lại; rỗng hướng dẫn bỏ lọc/tạo mẫu.
Mutation có xác nhận, khóa nút khi gửi; revision server chống thao tác cũ.
Nút/input tối thiểu 44px; focus hiển thị, label rõ, aria-live cập nhật kết quả.
Tự động chỉ theo luật template và quyền actor hiện hữu; không giả lập runtime.
