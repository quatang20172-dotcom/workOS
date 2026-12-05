# B32 — Sau hoàn tất

Khách đánh giá kết quả, đặt lại brief và tìm tệp cuối theo thương hiệu. Admin theo dõi CSAT và xử lý đánh giá thấp.

```mermaid
flowchart LR
  Completed[Đơn Hoàn tất] --> Rating[1–5 sao + góp ý + đồng ý portfolio]
  Rating --> Low[≤3 sao: Cần xử lý]
  Completed --> Reorder[Đặt lại việc này]
  Reorder --> Edit[Sửa brief và bộ thương hiệu]
  Edit --> Confirm[Xem lại rồi gửi báo giá mới]
  Completed --> Packages[Gói SME đang bán và giá thật]
  Account[Tài khoản] --> Library[Tệp cuối theo thương hiệu / phiên bản / tải về]
```

Wireframe: đơn → [Đánh giá: ○1 ○2 ○3 ○4 ○5] [Góp ý] [□ Cho phép dùng làm portfolio] [Lưu đánh giá] / [Đặt lại việc này] / [Gợi ý tiếp theo: tên, giá, chọn gói]. Báo cáo → CSAT theo dịch vụ và chuyên viên, số mẫu; đánh giá thấp có góp ý và nút Đã xử lý. Tài khoản → Thư viện tệp bàn giao → thương hiệu → đơn, phiên bản, tên tệp, Tải về.

Trạng thái: đang tải, lỗi kèm Thử lại, chưa có đánh giá/gói/tệp; chặn gửi kép khi lưu. Form đặt lại dùng catalog hiện hành, yêu cầu xem lại trước gửi, không tự đặt đơn hoặc sao chép thanh toán. Bộ thương hiệu bị lưu trữ cần chọn lại. Không bật sẵn đồng ý portfolio. Radio có nhãn sao, input có label, thông báo lỗi role=alert, thành công role=status; dùng Btn và Tailwind token hiện có.
