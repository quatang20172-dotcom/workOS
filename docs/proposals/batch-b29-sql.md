# B29 — Đề xuất mở rộng transaction cho ghim/thread khách

Không có SQL/migration thực thi trong patch này. Bản non-SQL lưu góp ý vị trí/timecode trong note và event của transaction review hiện hữu. Nếu nghiệm thu yêu cầu ghim/thread giống đầy đủ màn đăng nhập, cần phần sau do Hark/Lovable thực hiện.

- Mở rộng transaction review bằng một RPC riêng nhận round snapshot, claims đã xác thực server-side, tên khách, quyết định và danh sách annotation có giới hạn; không thay chữ ký RPC hiện hữu đang phục vụ batch song song.
- Trong cùng khóa advisory theo order và thứ tự khóa order → round: kiểm round hiện hành/pending/client, trạng thái order, nonce chưa thu hồi và hạn token bằng thời gian DB. Kiểm asset cùng order/version/kind=preview, tọa độ/timecode/duration; chỉ sau khi mọi dữ liệu hợp lệ mới ghi.
- Ghi review-comments vào collection JSONB hiện hữu với ID ổn định theo round + lần quyết định + index; giữ assetId/x/y/timeSec/endSec và label PDF/trang, customer của đơn, authorRole=client, round. Ghi nguồn guest + tên khách tự khai trong metadata chỉ server đặt.
- Cập nhật round/order/lượt sửa/payment intent như transaction cũ và thêm event chứa “qua link duyệt” + tên khách; toàn bộ commit cùng nhau. Replay không tạo comment/lượt sửa/event thứ hai.
- Bổ sung cùng semantics cho local backend thông qua planner collection hiện hữu; không đặt luật trong payload-lite.
- Non-SQL follow-up: action chuyển sang RPC mới; snapshot hydrate comment như review đăng nhập; trang công khai chỉ nhận projection của chính round. Thêm test rollback/concurrent revoke/expiry-at-commit/replay và test snapshot đọc ghim. Không fallback sang chuỗi create comment rồi decide vì có thể để lại comment khi quyết định thất bại.

Không cần bảng mới. Không triển khai/chạy RPC đề xuất trong batch này; mọi tính năng non-SQL hiện chỉ gọi RPC đã tồn tại ở HEAD.
