# B31 — Tải việc và SLA

Mục tiêu: điều phối thấy tải từng chuyên viên, phát hiện thiếu thời gian và chọn người phù hợp.
Sản xuất/Bảng việc hiển thị bảng Tải việc phía trên cột việc; mỗi thẻ/dòng có nhãn SLA.
Chi tiết việc hiển thị giờ cần/còn và select gợi ý, lý do ngay trong option.
Tổng quan hiển thị số việc Ổn / Sát hạn / Trễ và liên kết việc rủi ro.
Cài đặt/Doanh nghiệp có form riêng lưu cấu hình sản xuất, không dùng nút lưu tài chính.

```mermaid
flowchart LR
  A[Bảng việc: tải và SLA] --> B[Chi tiết: chọn chuyên viên]
  B --> C[RPC kiểm quyền và trạng thái]
  C --> D[Tải lại projection và snapshot]
  E[Cài đặt sức chứa, giờ, cỡ dịch vụ] --> A
```

Wireframe:
- Tải việc | Làm mới tải việc
- Chuyên viên | Số việc | Điểm / sức chứa | Sát hạn | Trễ
- Chi tiết: SLA · cần ~x giờ · còn y giờ làm việc
- Người phụ trách: [Tên · đúng/chưa có kỹ năng · điểm/sức chứa] [Phân công]
- Cài đặt: mặc định 5 điểm; sức chứa từng người; giờ bắt đầu/kết thúc; ngày; S/M/L từng dịch vụ.

Mặc định 8–17 giờ, thứ Hai–thứ Sáu, múi giờ Việt Nam. Giờ nguyên, không ca qua đêm.
Stage dùng tỷ lệ ước lượng SLA dịch vụ: tiếp nhận 100%, sản xuất/sửa 65%, nộp 30%, QC 25%, khách duyệt 10%; stage còn lại 100%.
Trễ: hết hạn hoặc số giờ còn lại nhỏ hơn giờ cần. Sát hạn: dư 0–2 giờ. Ổn: dư >2 giờ.
SLA thiếu hạn/dịch vụ: Chưa đủ dữ liệu. Chờ cọc/chờ thanh toán/đã kết thúc không tính tải.
Cỡ mặc định: post S, logo M, video/landing L, dịch vụ khác M; có thể chỉnh.
Gợi ý ưu tiên kỹ năng khớp mã dịch vụ, tải điểm thấp nhất, ID ổn định; cảnh báo vượt sức chứa nhưng không chặn điều phối.
Chưa phân công >4 giờ đồng hồ từ lần thanh toán cọc thành công cuối cùng: Cần xử lý. Không suy đoán ngày cọc từ createdAt/updatedAt.
Dữ liệu cũ thiếu paidAt không tự tạo cảnh báo.

Trạng thái: Đang tải tải việc…; Chưa có chuyên viên hoạt động.; lỗi có nút Thử lại.
Đọc projection 30 giây/lần và khi focus, dừng khi unmount. Lưu có disabled và phản hồi thành công/lỗi.
Dùng label/aria-label cho input, table header scope, badge có chữ và tooltip, không dựa riêng vào màu.
Bảng có overflow ngang trên mobile. Dùng Btn và token Tailwind hiện có. Không thêm route.
