# B15 · Sản xuất — chờ Hark chạy gate

HEAD đầu vào: `5c159a0`. Không tạo commit, chưa nghiệm thu.

## Thay đổi

- `legacy/screens/admin/Jobs.tsx`: bỏ panel chi tiết và WorkRequests nhúng; một hàng ListToolbar dùng cho cả Kanban/danh sách, có dịch vụ/người phụ trách; cột rỗng theo nội dung; giữ mặc định danh sách trên mobile.
- `legacy/components/ListToolbar.tsx`: hàng lọc dùng chung.
- `legacy/screens/admin/JobDetail.tsx`: trang canonical có sáu tab Tổng quan, Brief, Duyệt, Tệp, Thanh toán, Nhật ký; tái sử dụng action hủy/gia hạn/tặng sửa/agent/đối tác/Q&A. Hủy vẫn qua modal xác nhận. Stepper và thông tin người phụ trách trên Tổng quan. Video dùng SavedVideoProof không có onPin; trả lời qua ReviewThreads theo work.manage.
- `legacy/components/ReviewThreads.tsx`: tùy chọn readOnly, mặc định giữ hành vi cũ; người chỉ work.read không thấy form mutation.
- `legacy/App.tsx`, `legacy/nav.ts`: chỉnh cục bộ hash router để mở JobDetail trước dispatch tab hub; thêm tab Việc qua chat. orders.read mở chi tiết thanh toán được; Duyệt/Tệp chỉ hiện cho quyền đọc việc/điều phối/QC.
- `legacy/screens/admin/Approvals.tsx`: các dòng hàng chờ và liên kết mở chi tiết trỏ về trang canonical tab Duyệt. Giữ công cụ duyệt hiện có trong hàng chờ.
- `legacy/screens/admin/AdminOrders.tsx`: dòng đơn và link mã mở tab thanh toán; xuất CSV chính danh sách đã lọc/sắp xếp.
- `legacy/lib/job-detail.ts`, `legacy/lib/orders-csv.ts`: hợp đồng tab/URL, fallback tab sai về Tổng quan; CSV bảy cột đúng thứ tự, tiền dạng số, escape text, BOM và CRLF, thu hồi object URL sau tải.
- `server/actions/delivery.ts`: cho getOrderReceipt dùng quyền orders.read/finance.manage bên cạnh quyền hiện có; không mở quyền này cho asset APIs. Việc đọc orders/payments vẫn qua collection access với user và overrideAccess=false.
- Ba file test mới: `legacy/lib/job-detail.test.ts`, `legacy/lib/orders-csv.test.ts`, `legacy/screens/admin/JobDetail.test.tsx` cho fallback route/tab, CSV sau lọc/escape/số tiền, sáu tab và ẩn hủy/upload cho work.read.

Các đường dẫn src ở trên tương đối với `src/workos/`.

## Quyết định và giới hạn

- HEAD này chưa có B14. Chỉ nối Approvals hiện hữu; Hark cần rà liên kết hàng chờ của B14 khi ghép batch. Search header vốn dùng #/admin/viec/<mã> và nay mở trang canonical, không cần sửa Search.
- Người chỉ orders.read không gọi APIs xem trước/tệp/vòng duyệt. Chi tiết giao dịch chỉ hiện theo finance.read/finance.manage; tổng đã thu vẫn lấy từ snapshot đơn. Biên nhận dùng RPC hiện hữu, không có route biên nhận hoặc endpoint mới.
- Không sửa SQL, migration, engine, file sinh hoặc secret; không cần đề xuất SQL. App/nav chỉ có thay đổi cục bộ cần thiết.
- Chưa kiểm browser, tải CSV thật, phát MP4 thật, deep link qua Search/QC hoặc persistence/action thật. Test UI dùng mock và SSR; chưa có bằng chứng nghiệm thu runtime.

## Kiểm chứng và việc Hark còn làm

- Giải nén không tương tác bằng Python vì thiếu unzip. Lệnh giải nén chạm timeout 60 giây; sau đó Git nhận HEAD đúng và working tree sạch trước sửa.
- Không cài/tải package/tool, không tạo node_modules. Do yêu cầu baseline của môi trường, đã thử `bun install && bun run test`; dừng ngay `bun: command not found` (127), không cài đặt gì. Các lệnh `bun run test` và `bun run build:node` cuối cũng dừng ở lỗi thiếu Bun (127), không thực thi test/build. Chưa chạy tsc/lint.
- `git diff --check` không báo lỗi. Patch xuất từ thay đổi đầu tiên, cập nhật sau từng bước, có file mới qua git add -N.
- Hark cần git apply --check trên HEAD đích; chạy tsc, toàn bộ test, build:node; rà thay đổi quyền biên nhận, CSV và diff; smoke seed admin/work.read/finance, sáu tab, hủy có xác nhận, agent/đối tác, mobile, mở từ Bảng việc/QC/Search và tải CSV. Chỉ commit sau khi đủ gate.
