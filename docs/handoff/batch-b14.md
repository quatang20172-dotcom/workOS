# B14 — Chờ Hark nghiệm thu

HEAD: 5c159a0. Patch đã xuất từ thay đổi đầu tiên, cập nhật sau từng bước. Chưa tạo commit.

## Đã sửa
- ui.tsx: bổ sung ListToolbar, StatCard/StatRow (tối đa 4), Section, DetailLayout, SettingsLayout/StickySaveBar, Stepper, Skeleton; dùng lại CountBadge. Empty bắt buộc cta hoặc hint; cập nhật các nơi gọi, khách có liên kết Trợ lý.
- AdminDashboard.tsx: 4 chỉ số, việc chờ top 5, chip trạng thái, cảnh báo khi có, 5 đơn mới nhất; một nút Làm mới. Reports.tsx nhận OperationsReport và ngưỡng HKD theo tiền đã thu trong năm.
- PendingWork.tsx: chế độ compact và danh sách–chi tiết dùng DetailLayout; giữ liên kết xử lý từ server.
- Inbox.tsx: chưa chọn thì danh sách toàn chiều rộng, số chưa đọc, nhãn Chờ nhân viên trả lời, xử lý lỗi tải. Approvals.tsx dùng ListToolbar với tìm kiếm.
- App.tsx: chuông có Đánh dấu tất cả đã đọc và Xem tất cả theo vai trò, không tự đọc khi mở.
- job-machine.ts, Jobs.tsx, store.tsx: chung JOB_STAGE_LABELS. router.ts bỏ query khi khớp route; Jobs đọc stage trong hash query và cho bỏ lọc.
- ModuleWorkspace.tsx: chiều cao control, nhãn Làm mới, skeleton và lỗi tải tiếng Việt.
- ui.test.tsx, AdminDashboard.test.tsx: test render empty/action, hợp đồng type thiếu cta/hint, giới hạn StatRow, save bar, dashboard rỗng và nhãn stage dùng chung.

## Kiểm chứng và phần còn lại
Chỉ rà mã và git diff --check; không có kết quả test/typecheck/build/smoke để báo. Không cài gói, không tạo node_modules. Hark cần chạy đủ apply-check, tsc, toàn bộ Vitest, build:node, rà diff và smoke desktop/mobile trước khi commit.

Smoke cần ưu tiên: stage query qua hash router và alias; ba tab Cần xử lý; hội thoại chưa chọn/ID không tồn tại; mở từng loại việc chờ; quyền hạn chế; chuông đọc toàn bộ; các CTA empty theo vai trò; save bar khi dirty/disabled. Bộ test mới chưa chạy, có thể cần điều chỉnh fixture/mock sau gate.

Giới hạn: cảnh báo Tổng quan hiện tập trung đơn chạm trần/tạm dừng/lỗi/mất phản hồi/cần can thiệp; cảnh báo đối tác/runtime trước đây trong ModuleAttention không còn được render trên Tổng quan. Không thay đổi backend, SQL, migration, file sinh hoặc secret. Ngày toàn ứng dụng vẫn dùng helper hiện hữu; chưa chuẩn hóa toàn bộ dd/MM/yyyy giờ Việt Nam. Chưa có test riêng Bell/Inbox/PendingWork hay kiểm chứng responsive thực tế.
