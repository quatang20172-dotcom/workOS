# W2 tiếp nối W3 — đề xuất ghi stage history trong RPC nguyên tử

Không có SQL/migration được viết hoặc áp dụng trong W3. Không cần collection/bảng mới.

## Khoảng thiếu được xác nhận bằng đọc mã

Hook Orders đã ghi `commercial_stage` vào JSON `events`. Tuy nhiên RPC cập nhật trực tiếp `app_docs` không gọi hook:

- `workos_open_review_round`, `workos_decide_review_round` trong `0008_review_round_decisions.sql`.
- `workos_pay_deposit_credit` và `workos_pay_final_credit` trong các migration credit hiện hữu.
- Local credit RPC trong `local-backend.server.ts` cũng cập nhật trực tiếp; W3 không sửa engine. Local review đã dùng planner trong collections nên W3 bổ sung tại planner đó.

Vì vậy W3 chưa bảo đảm lịch sử đầy đủ trên mọi backend; không được nghiệm thu stage history production chỉ dựa vào test planner local.

## Yêu cầu cho đợt SQL được chủ dự án cho phép

1. Giữ snapshot order trước mutation trong transaction/khóa order hiện có. Tính stage trước/sau theo đúng `commercialStage` của `pipeline-policy.ts` (bao gồm ưu tiên deliveredAt, completed, awaiting_deposit, awaiting_final, client_review, accepted, active).
2. Khi stage thực sự đổi sang một stage hợp lệ, append một event có `kind=commercial_stage`, `stage`, `enteredAt=stamp`, cùng `id`, `t` milliseconds, `actor=system`, `internal=true`, `text` như helper `recordCommercialStage`. Không thay thế lịch sử/event nghiệp vụ cũ.
3. Append trong chính transaction thanh toán/duyệt, trước publish. Replay cùng quyết định/thanh toán không thêm event; thay hạn/ghi chú không thêm event nếu stage không đổi. Không ghi nối bằng một request sau RPC vì mất tính nguyên tử và có thể ghi sai khi chạy đồng thời.
4. Đồng bộ local credit qua policy thuộc collections được gọi từ adapter, không nhét quy tắc mới vào payload-lite. Giữ quyền service_role, khóa, so sánh expected, rollback và idempotency hiện hữu.
5. Test parity local/Supabase: deposit→production; production→review; review→production khi yêu cầu sửa; review→final hoặc delivered khi đủ tiền; final→delivered; retry/replay/rollback và hai quyết định song song. Không backfill thời gian stage chính xác từ updatedAt.

## Dữ liệu cũ

Timestamp báo giá hiện chỉ suy từ createdAt nên đánh dấu `estimated` trong projection; vẫn dùng để nhận diện đã có báo giá, nhưng không đưa vào mẫu thời gian trung bình. Muốn đo chính xác quote sent sau draft cần quyết định JSON lưu lịch sử quote trong đợt schema riêng; W3 không thêm field/collection để lách giới hạn. Tuổi hiển thị có dấu ≈ khi không có enteredAt thật.
