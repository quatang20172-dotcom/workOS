# N1 · Đề xuất chốt biên bản và quyết định trong một giao dịch

Không có SQL/migration trong N1B. Production dùng CAS để ghi bằng chứng tạm trên vòng còn `pending`, rồi gọi RPC quyết định hiện có với nguyên bản vòng vừa ghi. Danh sách, bản in, xác minh mã và outbox đều chỉ nhận bản ghi qua kiểm tra `finalizedAcceptance`. Nếu bước quyết định lỗi, CAS dọn bằng chứng của đúng lượt khi bản vòng chưa đổi; nếu tiến trình chết hoặc kết nối mất, bằng chứng tạm có thể còn trong dữ liệu nội bộ nhưng không được công bố. Không sửa trực tiếp các vòng đã chốt để dọn bằng chứng.

## Thay đổi đề nghị

- Thêm RPC service-role dành cho quyết định vòng khách có bằng chứng. Tái dùng khóa theo đơn và thứ tự khóa đơn → vòng của RPC hiện tại. Không cấp quyền gọi cho `anon` hoặc `authenticated`.
- Trong khóa, kiểm đủ bản vòng kỳ vọng, phiên bản đơn, khách sở hữu hiện tại, trạng thái đơn `active/client_review`, loại vòng, nguồn duyệt, hiệu lực/nonce của liên kết nếu dùng, và bằng chứng khớp ID vòng, ID đơn, người duyệt và quyết định. Hash do server tính; không nhận bằng chứng hoặc hash từ browser.
- Ghi snapshot/hash cùng lúc với chuyển trạng thái vòng, nhật ký, đơn, khoản thu cuối và ghi chú sửa nhỏ. Cùng quyết định trả bản đã chốt, không thay hash; quyết định khác trả xung đột. Yêu cầu sửa/QC không sinh biên bản. Giữ việc reconcile outbox bằng khóa duy nhất theo sự kiện/vòng/người nhận/kênh.
- Khi triển khai, thêm RPC trước rồi chuyển ứng dụng sang RPC mới; không xóa rồi tạo lại RPC cũ trong lúc còn instance cũ. Xử lý bằng chứng tạm cũ qua một thao tác bảo trì có điều kiện khóa vòng; không tự tạo lại mã SHA-256 cho biên bản lịch sử.

## Kiểm chứng đề nghị

Dùng Postgres thử và hai kết nối đồng thời: cùng quyết định/cùng link, account cạnh tranh với link, approve cạnh tranh với request changes/thu hồi/cập nhật đơn, lỗi ghi payment và mất phản hồi sau commit. Kiểm chỉ có một hash/nhật ký/khoản thu cuối, pending hoặc rollback không có bằng chứng mới, và luôn xác minh được hash thắng sau retry. Chỉ chạy sau khi có batch migration riêng.
