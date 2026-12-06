# N1B · Biên bản nghiệm thu — bàn giao Hark

Nền: `f5b12d0a1b580df5a1e783f5554d8bfa946840a6`. Không đổi migration, engine, dependency, registry, RA hoặc N2. Không tạo commit.

## File đã đổi

- `src/workos/server/collections/review-acceptance-policy.ts`, `review-acceptance.server.ts`: bằng chứng v2 chứa tên, nguồn, thời điểm và mã băm IP nếu có. HMAC dùng khóa ngẫu nhiên riêng cho bản ghi, không lưu khóa; không thể dùng mã để tra/đối chiếu IP giữa các biên bản. Không lưu IP thô hoặc User-Agent mới. Hash v1 vẫn xác minh được; projection không trả metadata thô cũ, nonce hoặc ID tài khoản.
- `src/workos/server/actions/reviewRounds.ts`, `reviewLinks.ts`: đọc theo quyền và phạm vi đơn; khách chỉ xem biên bản của mình, staff cần quyền đọc phù hợp và là `order.reviewer`, admin ứng dụng (vai trò của chủ Studio) xem mọi đơn. Link còn hiệu lực, chưa thu hồi có thể gửi lại approve của chính link đó mà không ghi thêm, nhưng không mở lại preview hoặc nhận công của một lượt duyệt khác. Public verify chỉ trả `{ valid: boolean }` với mã đúng dạng; sự cố đọc DB vẫn báo lỗi dịch vụ để thử lại.
- `src/workos/server/actions/review-round-mutations.test.ts`, `reviewLinks.test.ts`, `orderAcceptances.test.ts`, `src/test/acceptance/cross-role.test.ts`: cập nhật mock write; test quyền, hash sai/metadata giả hoặc tạm, tương thích v1, dữ liệu khách vãng lai, đồng thời/retry, không tạo khi yêu cầu sửa và rollback của adapter local.
- `src/workos/server/notification-outbox.server.test.ts`: kiểm reconcile chỉ tạo sự kiện sau khi vòng chốt; mỗi kênh một hàng theo khóa hiện có, kể cả chạy lại/đồng thời, không đưa tên hay hash vào thông báo. Việc gửi kênh thật không nằm trong batch.
- `src/workos/legacy/screens/OrderAcceptancePrint.tsx`, `OrderAcceptancePrint.test.tsx`, `docs/design/order-acceptance.md`: ngày giờ tuyệt đối (giờ Việt Nam), nhãn tiếng Việt, mã/tên tệp dài xuống dòng, A4 lặp đầu bảng và ẩn điều hướng; test markup, in, trạng thái lỗi/thử lại.
- `docs/proposals/batch-n1-sql.md`: thiết kế chuyển hai bước CAS thành một RPC SQL nguyên tử, chỉ là đề xuất. `docs/handoff/batch-n1.md`: bàn giao này.

## Giao dịch và giới hạn

- Local: bằng chứng được ghi cùng vòng, đơn, nhật ký, payment/sửa nhỏ trong một lần đổi tên file nguyên tử. Replay cùng quyết định không ghi lại. Test mô phỏng lỗi rename, không chứng minh IO nhiều tiến trình.
- Production: CAS gắn bằng chứng tạm với đúng bản vòng kỳ vọng; RPC quyết định mới chốt trạng thái. Mọi đường đọc/xác minh/outbox đều kiểm vòng khách đã duyệt, actor/order/version/decision khớp và hash toàn vẹn. Nếu CAS tranh chấp khi vòng vẫn pending, client có thể cần tải lại và thử lại; không tạo bản thứ hai. Nếu timeout/crash để lại staging, nó không được công bố. CAS không khóa đồng thời vòng và đơn trong cả hai bước. Outbox được reconcile sau commit, không ghi chung giao dịch với vòng.
- Không sửa cơ chế ghi annotation qua link: nằm trước RPC quyết định, không thuộc giao dịch nghiệm thu; hai lượt gửi đồng thời vẫn có thể tranh chấp ở annotation.
- Chỉ lấy IP thông qua `getRequestIP`; chỉ tin header proxy khi cấu hình `TRUST_PROXY` và proxy đã được khóa đúng cách. Không có IP hợp lệ thì ghi `null`. Bản ghi v1 cũ có thể còn IP thô trong DB nội bộ; không backfill hoặc đổi hash trong patch.

## Gate và phần còn lại

Đã kiểm `git diff --check` và `git apply --cached --check` trên index theo commit nền. Không cài gói và **không chạy Vitest, tsc, lint hay build** trong sandbox. Không có kết quả pass, cũng chưa smoke trình duyệt. Hark áp patch trên commit nguồn, chạy tsc, toàn bộ Vitest và `build:node`; smoke 360 px và Print Preview/PDF A4 với tên tệp, ghi chú và mã dài. Smoke Supabase hai request đồng thời, thu hồi link, lỗi giữa CAS/RPC và outbox reconcile; rà quyền bằng admin, staff được giao/không được giao và hai khách khác nhau. Đề xuất SQL để xử lý nguyên tử hoàn toàn là follow-up riêng.
