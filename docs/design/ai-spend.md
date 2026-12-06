# RA1 · Chi phí AI

Mục tiêu: admin phân biệt USD do runtime báo, VND tham khảo, credit và lượt chưa rõ giá trước khi cho chạy tiếp. Dùng lại `Page`, `Btn`, kiểu chữ và token Studio; dành màu nhấn cho mức sử dụng, cảnh báo có chữ kèm màu.

```mermaid
flowchart LR
  A[Cài đặt trần Studio và hạn mức trợ lý] --> B[Xem chi phí tháng và số dư]
  B --> C{Có thể nhận lượt mới?}
  C -->|Có| D[Lịch sử: USD và VND tham khảo]
  C -->|Không| E[Thông báo giới hạn]
```

- Trung tâm trợ lý: tiêu đề → chi phí tháng và thanh tiến độ → mở chi tiết theo trợ lý/nguồn → danh sách và lịch sử. Màn Máy chạy AI có thêm thẻ Credit AgentRun; Tổng quan chỉ có một dòng liên kết.
- 360px: một cột, số tiền xuống dòng khi cần; dùng dạng nhãn/giá trị, không bắt cuộn ngang. Dùng `summary` và nút có focus; thanh có tên đọc màn hình, ngưỡng viết bằng chữ.
- Đang tải: “Đang đọc số dư AgentRun…”. Không có tài khoản/lỗi: giải thích không có số liệu, không hiển thị số 0 giả. Lịch sử cũ: “Chưa rõ giá”.
- Cài đặt: trần USD, ngưỡng phần trăm phân cách bằng dấu phẩy, bật/tắt chặn, tỷ giá. Phân biệt 0 = không giới hạn và ngưỡng cảnh báo với tiền thật.
