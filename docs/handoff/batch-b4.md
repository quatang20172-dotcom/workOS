# B4 · Proofing v2 A — bàn giao một phần, chưa nghiệm thu

HEAD đầu vào: 8f67bc1. Patch: batch-b4.patch. Không tạo commit vì chưa qua cổng kiểm.

## File đã đổi và lý do

Các đường dẫn src bên dưới tương đối với src/workos/:

- server/collections/ReviewRounds.ts: collection review-rounds với đủ trường của issue. Chặn toàn bộ truy cập trực tiếp; chưa có action ghi.
- lib/payload.ts: đăng ký collection trên app_docs, không cần SQL để đăng ký.
- server/collections/ReviewComments.ts: relationship round tùy chọn, khóa create/update qua access thường; giữ round khi khách trả lời/xác nhận. Không yêu cầu backfill comment cũ.
- server/collections/review-round-policy.ts: quy tắc thuần cho QC cùng đơn/cùng phiên bản, phân tầng quyết định, comment bắt buộc với minor changes, dự kiến số lượt sửa, replay/conflict và quá hạn tính khi đọc. Đây là policy cho bước tiếp theo, chưa nối đường ghi thực tế.
- server/actions/reviewRounds.ts: listReviewRounds(code), xác thực user active; staff cần work.read/work.manage/approvals.manage, khách cần sở hữu đơn và không có partner/shop membership. Khách chỉ đọc tầng client; staff đọc cả hai tầng. Trả projection và overdue, không sửa dữ liệu.
- actions/reviewRounds.ts, server/registry.ts: nối action chỉ đọc qua RPC hiện hữu.
- server/collections/review-round-policy.test.ts: 6 test policy, không chứng minh idempotency persistence hoặc race safety.
- server/actions/reviewRounds.test.ts: 5 test đọc/phân quyền/projection; đơn legacy trả danh sách vòng rỗng.
- docs/proposals/batch-b4-sql.md: SQL whitelist CAS đề xuất và hợp đồng giao dịch nhiều document cần duyệt trước khi nối mutation.

## Kết quả xác minh

- Giải nén Python vào thư mục mới; command hết thời gian 60 giây nhưng mã nguồn và git đã hiện diện, các file làm việc đọc được. Chưa xác minh toàn bộ ZIP đã giải nén đủ.
- Lệnh baseline bun install && bun run test dừng ngay với bun: command not found (127). Không có gói nào được cài, không tạo node_modules.
- Vitest, typecheck, build và smoke chưa thực thi thành công; không có kết quả pass. Chưa kiểm chứng trình duyệt hoặc tích hợp thật.
- Chỉ rà diff/whitespace và tính áp dụng patch bằng Git; kết quả cụ thể nằm trong comment bàn giao.

## Quyết định và phần còn lại

B4 chưa hoàn thành. Không mở mutation bằng chuỗi payload.update vì không bảo đảm quyết định, comment, lượt sửa và event nguyên tử. Không thay engine, migration, file sinh hoặc secret.

1. Long/Hark duyệt phương án SQL trong docs/proposals/batch-b4-sql.md. Chỉ mở rộng CAS cho review-rounds chưa đủ bảo đảm ghi nhiều document khi request bị ngắt.
2. Triển khai giao dịch thật và local adapter tương đương; nối openReviewRound, decideReviewRound, setReviewDue. Policy hiện tại chưa được dùng bởi luồng review cũ; không tuyên bố đã thay cơ chế duyệt hiện hữu.
3. Chốt nghiệp vụ Studio đồng ý sửa nhỏ miễn phí; hiện policy minor changes dự kiến không trừ lượt, nhưng chưa có trạng thái lưu việc Studio đồng ý.
4. Thiết kế trong docs/design trước khi xây UI Revise/Approvals/Jobs. Chưa có thanh phiên bản, so sánh hai bản, slider, ba nút quyết định, hạn phản hồi hoặc hàng chờ quá hạn.
5. Nối tự mở QC khi có bản nháp mới; chặn mọi đường duyệt cũ có thể bỏ qua QC, không chỉ action mới.
6. Nối round vào comment bằng action tin cậy có kiểm tra cùng đơn/version; giữ hiển thị comment legacy không round. Snapshot/UI hiện hữu chưa đổi; test hiển thị legacy thực tế chưa viết.
7. Hark chạy git apply --check trên HEAD mục tiêu, tsc, toàn bộ test, build:node, đọc diff và smoke local đủ luồng admin/khách trước khi commit. Bổ sung integration test duplicate/concurrent decisions, rollback và đếm revision thực tế.
