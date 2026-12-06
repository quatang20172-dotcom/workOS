# C1 — Đề xuất, không có SQL thực thi

Khoản cọc kết hợp ghi payment credit, ledger, intent và đơn qua nhiều lần ghi. Dùng giao dịch service-only theo khóa đơn để kiểm chủ sở hữu/trạng thái, trừ credit và cập nhật số còn thiếu cùng commit. Tái cấp mã dưới cùng khóa: dùng lại mã mới hợp lệ, đóng mã bị thay thế, không dùng lại số cọc ban đầu, quy định đối soát khoản đến trễ. Chốt liên kết báo giá, đơn, intent trong một giao dịch có idempotency.

Nghiệm thu: 2 request đồng thời, timeout sau commit, replay mã cũ, chuyển khoản đến trễ, rollback từng bước, khách khác và đơn hủy. Không viết migration trong C1; chuyển Hark/D1 xem xét.
