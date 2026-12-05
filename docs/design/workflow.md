# K2 · Quy trình dịch vụ

Mục tiêu: điều phối cấu hình các bước rõ ràng, nhân sự và khách biết ai cần xử lý tiếp.

Luồng: Dịch vụ & gói → Quy trình → tạo/chọn mẫu → gán dịch vụ, chỉnh bước → lưu phiên bản mới.
Đơn đang hoạt động → Khởi tạo quy trình → Bắt đầu bước → AgentRun hoặc duyệt → bước kế tiếp.
Đơn đang chạy giữ nguyên bản mẫu đã chốt. Đơn cũ khởi tạo bằng thao tác rõ ràng, không backfill khi đọc.
Khách dùng mục Duyệt hiện có để xem media, duyệt hoặc yêu cầu sửa; sau đó đồng bộ quyết định vào quy trình.
Giao chỉ xác nhận sau duyệt cuối, thanh toán đủ và có tệp gốc. Không tự quyết toán hay giả lập giao tệp.

```mermaid
flowchart LR
  A[Mẫu theo dịch vụ] --> B[Bản chốt trên đơn]
  B --> C[Bắt đầu bước]
  C --> D[AgentRun thật]
  C --> E[Studio duyệt]
  C --> F[Vòng khách duyệt hiện hữu]
  D --> G{Kết quả}
  G -->|Lỗi| H[Giữ bước · kiểm tra · thử lại rõ ràng]
  G -->|Đạt| E
  E --> I[Bước kế tiếp]
  F -->|Duyệt| I
  F -->|Yêu cầu sửa| C
  I --> J[Giao khi đủ điều kiện]
```

Wireframe:
- Danh sách: tên mẫu · phiên bản · số bước · Sửa; Tạo quy trình.
- Editor: tên; checkbox dịch vụ; mỗi bước: tên, loại, agent, hướng dẫn, đầu vào từ bước trước, SLA giờ, cần duyệt, quay lại; Lên/Xuống/Xóa/Thêm; Lưu phiên bản mới.
- Timeline: tên quy trình · phiên bản; bước · người giữ · trạng thái · hạn/còn giờ · lịch sử lần chạy · chi phí theo đơn vị nguồn · xem đầu ra (Studio).
- Hành động: Khởi tạo / Bắt đầu / Duyệt / Yêu cầu sửa / Thử lại / Đồng bộ / Mở mục Duyệt.

Trạng thái: Đang tải; Chưa có mẫu; Chưa khởi tạo; Không tải/lưu được (thông báo lỗi + Làm mới); Đang lưu; Hoàn tất; Quá hạn.
Nếu runtime đang chạy khi mất kết nối, chỉ đồng bộ bằng bằng chứng đã lưu; không tự gửi lượt chạy mới.
Khách không thấy hướng dẫn nội bộ, đầu ra nháp agent, actor hoặc chi phí.
Dùng label cho mọi input, nút văn bản có tên rõ, thứ tự DOM theo bước, aria-live cho lỗi/trạng thái.
Nút đang xử lý bị khóa; reorder bằng bàn phím qua nút Lên/Xuống, không phụ thuộc kéo thả. Bố cục một cột trên mobile.
