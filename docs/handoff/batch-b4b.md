# B4B · Vòng duyệt và so sánh phiên bản — chưa nghiệm thu

Đầu vào: ZIP workos-f4955d3.zip, HEAD f4955d3. Long đã duyệt migration 0008 theo comment Hark ngày 04/12/2026. Không tạo commit khi chưa qua cổng kiểm.

## Đã đổi và lý do

- `drizzle/migrations/0008_review_round_decisions.sql`: giữ whitelist CAS của 0007 và thêm review-rounds; RPC mở vòng, quyết định, đổi hạn và xác nhận sửa nhỏ miễn phí. Khóa advisory theo order, sau đó khóa order trước round; ghi cùng transaction; quyền execute chỉ service_role. Không sửa migration cũ. `_journal.json` thêm entry 0008; các migration trước không có snapshot nên không tạo snapshot mới.
- `server/collections/review-transaction.ts`: planner nghiệp vụ cho local adapter. `local-backend.server.ts` dựng bản ghi kế tiếp mà không sửa cache trước, ghi file tạm rồi rename vào DB một lần. Không sử dụng nhiều payload.update để giả lập transaction.
- `server/actions/reviewRounds.ts`, `actions/reviewRounds.ts`: openReviewRound, decideReviewRound, setReviewDue và acceptReviewMinorChanges qua registry đã có. Kiểm tra active, sở hữu đơn, membership và quyền từng tầng. Khách không quyết định QC; staff không quyết định thay khách. SQL kiểm lại version, trạng thái, QC và lượt sửa trong khóa.
- `server/collections/ReviewRounds.ts`, `review-round-policy.ts`: thêm minorChangesStatus pending_studio/accepted. Duyệt kèm sửa bắt buộc ghi chú, tạo comment trong transaction, không trừ lượt; Studio phải bấm chấp thuận miễn phí riêng, ghi event và retry không thêm event.
- `server/actions/delivery.ts`: gửi bản nháp tăng version và mở QC trong RPC mở vòng (p_submit), SQL/local kiểm tra có preview đúng phiên bản.
- `server/actions/staff.ts`, `payment.ts`, `review.ts`, `collections/ReviewComments.ts`: đường duyệt cũ đi qua quyết định vòng mới; comment ghim gắn round được server xác thực. Khách legacy chưa có vòng phải chờ staff mở QC rồi client. Comment cũ không có round tiếp tục được giữ/đọc.
- Quyết định khách approved/approved_with_changes tạo payment intent phần còn lại với ID xác định trong cùng transaction để UI thanh toán hiện hữu tiếp tục hoạt động; replay không tạo intent thứ hai. Đơn trả đủ chuyển completed; chỉ ghi deliveredAt nếu có original thực tế. Không gọi cổng thanh toán thật hay giả lập giao dịch đã trả.
- `server/actions/snapshot.ts`, `legacy/store.tsx`: snapshot vòng duyệt theo đơn đã được phép đọc; khách chỉ nhận tầng client. Giữ logic gom comment legacy hiện hữu.
- `legacy/components/ReviewRoundPanel.tsx`: đọc vòng, hạn/quá hạn, quyết định, mở vòng/đổi hạn, xác nhận sửa nhỏ và lịch sử. Khóa nút khi lưu, có loading/error.
- `legacy/components/VersionComparison.tsx`: chọn hai tệp/phiên bản từ asset thật, ảnh cạnh nhau hoặc kéo thanh so sánh; PDF/text cạnh nhau, video có controls, định dạng khác mở tệp. URL có hạn được lấy lại qua action đã phân quyền. Không có renderer landing URL ngoài vì hợp đồng asset hiện tại chỉ lưu tệp upload.
- `legacy/screens/client/Revise.tsx`, `OrderDetail.tsx`: gắn UI quyết định và so sánh; gửi ghim đồng bộ lại snapshot sau quyết định.
- `legacy/screens/admin/Approvals.tsx`, `Jobs.tsx`: tầng duyệt, người giữ, hạn phản hồi và vòng quá hạn trong hàng chờ; staff thao tác tại chi tiết đơn. Bỏ checklist tĩnh được trình bày như kết quả QC ở màn Approvals.
- `docs/design/proofing-v2.md`: ghi luồng và bố cục trước khi sửa màn hình.

## Test đã viết (chưa chạy)

- `server/collections/review-transaction.test.ts`: 8 test cho replay/conflict, comment sửa nhỏ, lượt sửa, QC trước client, submit version, stale/closed, hạn và Studio đồng ý.
- `server/actions/review-round-mutations.test.ts`: 8 test mock phân quyền QC/client, round khác đơn, note, replay, lỗi SQL QC, đặt hạn và hết lượt sửa.
- `server/local-review-transactions.test.ts`: 5 test local adapter thật với filesystem mock: hai request cùng/khác quyết định, một lần publish, lỗi rename không đổi cache/DB, QC gate, expected cũ và giữ comment legacy không round.
- Các test trên không chứng minh PostgreSQL chạy đúng, quyền DB thực tế hoặc hiển thị trình duyệt.

## Kết quả xác minh và cổng còn lại

- ZIP có 404 entry; sau lệnh giải nén hết hạn 60 giây đã kiểm tra không thiếu file nào so với ZIP. Không tải công cụ, không tạo node_modules.
- Lệnh baseline `bun install && bun run test` dừng ngay: `bun: command not found` (127); không có cài đặt xảy ra.
- Lệnh cuối `bun run test`, `bunx tsc --noEmit`, `bun run build:node` đều dừng do không tìm thấy executable (127). Bộ test/typecheck/build chưa thực thi; không có số pass của run này.
- Chỉ kiểm tra tĩnh diff/whitespace và tính áp patch vào index HEAD. Kết quả cụ thể kèm comment bàn giao.
- Hark cần chạy đủ gate, smoke admin + khách với dữ liệu local, áp migration vào PostgreSQL thử nghiệm và kiểm tra concurrent same/different decisions, rollback khi insert payment/comment lỗi, REVOKE/GRANT và reload. Chưa áp migration lên database nào.

## Giới hạn cần Hark rà khi nghiệm thu

- Local backend có tính nguyên tử trong một process và một lần rename; chưa hỗ trợ nhiều process cùng ghi file local. Production dùng khóa PostgreSQL.
- Các tác vụ cũ ngoài review RPC vẫn có thể đọc/sửa toàn bộ JSON order bằng payload.update; khóa review không tự bảo vệ khỏi một tác vụ cũ ghi snapshot order đã lỗi thời. Cần kiểm thử tình huống đồng thời với hủy/đổi hạn giao/đối soát.
- Ghim và ảnh capture của API persistReviewBatch được lưu như comment trước quyết định chính thức; chỉ quyết định, comment sửa nhỏ bắt buộc, lượt sửa, payment intent và event nằm trong transaction. Nếu quyết định xung đột, ghim đã lưu có thể còn lại; API không tuyên bố rollback ghim đã gửi.
- Sửa nhỏ miễn phí có trạng thái chấp thuận và comment; chưa có hàng sản xuất riêng hay tự tăng phiên bản cho bản sửa nhỏ sau khi đơn đã bàn giao. Không tự xem việc chấp thuận là đã sửa xong.
- Chưa có test browser cho slider/iframe, dữ liệu legacy hay responsive. Không thay đổi file sinh tự động, supabase/migrations hoặc secret.
