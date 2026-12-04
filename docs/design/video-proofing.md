# B5 · Góp ý video theo thời gian

Trong Review Studio, danh sách video thật của phiên bản hiện tại nằm cạnh các tệp minh họa cũ. Chọn video → phát/tạm dừng → khi đã dừng, bấm khung hình để đặt ghim ở giây hiện tại → nhập góp ý → gửi chung với vòng khách đang mở.

Khung video giữ tỷ lệ gốc để tọa độ ghim không rơi vào khoảng đen. Điều khiển phát và thanh tua nằm ngoài vùng ghim. Thanh thời gian có nút chấm cho từng comment; danh sách comment có nhãn phút:giây, sắp theo thời gian, bấm để tua và dừng. Space phát/dừng, mũi tên trái/phải tua một giây khi focus khung video; không bắt phím trong ô nhập. Mọi điều khiển có nhãn tiếng Việt. Có trạng thái tải, lỗi tải video và danh sách trống; không dựng video giả khi không có tệp.

```mermaid
flowchart LR
  A[Chọn video] --> B[Phát / tạm dừng]
  B --> C[Bấm khung hình đang dừng]
  C --> D[Nhập comment ở phút:giây]
  D --> E[Gửi vòng góp ý hiện tại]
  D --> F[Bấm chấm hoặc comment để tua]
```

Wireframe: `[Danh sách tệp] / [Khung hình + ghim] / [Phát, thời gian, thanh tua + chấm] | [Comment phút:giây, nội dung, xóa] / [Gửi yêu cầu sửa]`.
