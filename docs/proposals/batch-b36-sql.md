# B36 — đề xuất CAS cài đặt và ngân sách

Không có migration trong patch này. app_globals hiện ghi toàn document bằng upsert; B36 kiểm expected ở action nhưng không nguyên tử giữa đọc và ghi.

Cần RPC service-only khóa slug studio-settings, so sánh revision hoặc JSON expected, merge duy nhất mục đã validate và nối audit trong cùng giao dịch. Với agentDefaults cần CAS từng scope. Quyền actor/section và whitelist payload phải được xác thực ở server trước RPC. Không cho client gọi RPC trực tiếp.

Muốn trần tháng USD nguyên tử giữa nhiều lượt/process phải reserve phần ngân sách khi admit run dưới cùng khóa agent/tháng; finalize đúng một lần theo provider usage, giữ reservation nếu trạng thái chưa rõ. Không quy đổi credit sang USD. Provider thiếu hard cap phải từ chối cấu hình trần hoặc có chính sách riêng được Long duyệt.

Bộ test DB cần hai người sửa cùng mục, hai mục khác nhau, rollback lỗi audit, retry idempotent, hai lượt cùng ngân sách và cancel/timeout chưa xác nhận chi phí. Global audit cần retention/export riêng nếu muốn giữ quá 200 lần thay đổi. Hark/Lovable triển khai SQL ở batch được phê duyệt riêng.
