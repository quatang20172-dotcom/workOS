# B6 · Inbox Cần bạn xử lý — chờ Hark chạy cổng kiểm

HEAD đầu vào: `d1fbb7e`. Không tạo commit khi chưa kiểm chứng test/typecheck/build. Patch gồm file mới qua `git add -N`.

## Thay đổi và lý do

Các đường dẫn src dưới đây tương đối với `src/workos/`:

- `lib/pending-work.ts`: hợp đồng projection của Inbox, không có arguments/output/error runtime.
- `server/collections/pending-work-policy.ts`: chuẩn hóa thời điểm, sắp hạn tăng dần rồi tuổi chờ giảm dần và ID ổn định. Ngày thiếu được xếp cuối.
- `server/actions/pendingWork.ts`: action đọc `listPendingWork`; dẫn xuất Q&A từ đơn input_required chưa trả lời, tool pending, vòng pending đúng phiên bản hiện tại, job/order/run failed hoặc awaiting_answer. Không có collection mới hoặc ghi dữ liệu khi đọc. Bỏ đơn hủy/vòng cũ; không lặp failed run của task; lượt chạy độc lập được thay thế khi có retry mới trong cùng agent/order/customer.
- `actions/pendingWork.ts`, `server/registry.ts`: nối RPC qua registry hiện hữu.
- `legacy/components/PendingWork.tsx`: UI tiếng Việt dùng chung, loading/error/empty/retry, lọc loại và Của tôi, tuổi chờ, hạn/quá hạn, link xử lý; polling 30 giây và refresh khi focus, hủy cập nhật sau unmount. Không có nút mutation mới.
- `legacy/screens/admin/Inbox.tsx`: mở rộng Inbox; tách phần hội thoại để người chỉ có quyền xem việc không gọi action hội thoại.
- `legacy/screens/client/Account.tsx`: khu vực Cần bạn xử lý cho khách.
- `legacy/components/ModuleAttention.tsx`: dùng Inbox chung; giữ danh sách đối tác/kết nối riêng với nhãn tương ứng, bỏ nhắc lỗi run 24 giờ bị trùng.
- `legacy/App.tsx`: badge việc chờ ở Inbox/tài khoản, cho phép nhân sự có quyền việc/duyệt mở Inbox; route việc cho phép work.read/work.manage/approvals.manage phù hợp quyền đọc đơn. Quyền ghi vẫn ở action hiện có.
- `legacy/components/WorkRequests.tsx`: nhận ID công việc từ link để mở modal đúng mục một lần, không tự mở lại mỗi lần polling.
- `legacy/screens/admin/ModuleAgents.tsx`, `legacy/components/AgentToolsPanel.tsx`: nhận ID yêu cầu tool, cuộn tới mục và mở phần tham số hiện có sau khi load.
- `server/actions/workforce.ts`: không đọc/trả tool evidence trong getWorkforce khi staff thiếu agents.manage; trước đây endpoint này trả arguments cho staff chỉ có agents.read + conversations.manage.
- `server/actions/pendingWork.test.ts`: mock test phạm vi khách A/B, membership, staff thiếu quyền tool, vô danh/inactive, đủ bốn loại, loại vòng cũ/đơn hủy, biến mất sau xử lý/retry và không ghi DB.
- `server/collections/pending-work-policy.test.ts`: hạn, tuổi chờ, ID ổn định, ngày thiếu/sai và timestamp milliseconds.
- `server/actions/workforce.test.ts`: bổ sung test không đọc tool evidence khi thiếu quyền và giữ exact arguments cho người có quyền duyệt; mock recovery để phép đọc không phụ thuộc runtime.
- `docs/design/pending-work.md`: luồng, wireframe, trạng thái và accessibility trước khi sửa UI.

## Quyết định quyền và dữ liệu

- Khách chỉ nhận câu hỏi và vòng client của đơn mình; kiểm sở hữu lại ngay cả khi adapter trả hàng ngoài where. Không trả nội dung câu hỏi, ghi chú QC hoặc tham số tool trong projection.
- Profile customer có partner/shop/agent membership active không được dùng như tài khoản khách trong Inbox. Portal đối tác/shop/operator hiện giữ luồng riêng; không mở thêm quyền bằng vai trò customer.
- Staff cần quyền đọc việc/vòng; tool cần agents.manage + agents.read + conversations.manage để mở được AgentToolsPanel hiện có; job workforce cần work.manage + agents.read + conversations.manage.
- Của tôi khớp customer, reviewer hoặc actor của run; việc điều phối/tool chưa có assignee cá nhân giữ responsible=null và nhãn vai trò, không giả vờ gán cho người đang xem.
- Chỉ đọc tên profile cho các ID đã có trong projection được phép; không trả email, điện thoại hoặc profile thô.
- Q&A chưa có hạn phản hồi riêng nên để Chưa đặt hạn; vòng dùng dueAt của round, job đơn dùng hạn của đơn. Không tự tạo hạn hoặc timestamp mới cho dữ liệu cũ.
- Nút Mở xử lý dùng Q&A/vòng/tool/job hiện có. Mutation và exact-argument CAS giữ nguyên; click trùng vẫn do action cũ xử lý, Inbox không tự duyệt.
- Không sửa SQL, migrations, engine, file sinh tự động hoặc secret. Không gửi thông báo bên ngoài.

## Kiểm chứng thực tế

- Đã giải nén không tương tác bằng Python vào thư mục mới, đọc hướng dẫn và bàn giao trong repo.
- Baseline `bun install && bun run test` dừng ở `bun: command not found` (127), trước khi cài thư viện. Không cài package/tool hoặc tạo node_modules.
- Lệnh kiểm cuối `bun run test`, `bun run build:node` dừng ở thiếu bun (127); `bunx tsc --noEmit` dừng ở thiếu bunx (127). Không có kết quả pass để báo.
- `git diff --check` sạch. `git apply --cached --check` với index tạm khởi tạo từ HEAD `d1fbb7e` thành công. Không chạm worktree/nhánh khác để kiểm patch.
- Chỉ thực hiện rà mã nguồn và kiểm tra Git; chưa chạy Vitest, TypeScript, build hay smoke trình duyệt.

## Hark cần làm / giới hạn

1. git apply --check trên HEAD đích; chạy tsc, toàn bộ Vitest, build:node và rà diff trước khi commit.
2. Smoke local admin, staff với custom permissions và hai khách: kiểm badge, lọc loại/Của tôi, mở đúng đơn/job/tool, trả lời Q&A, duyệt vòng/tool hai lần, quay lại Inbox rồi Làm mới; mục và badge biến mất ở lần tải tiếp theo.
3. Smoke 360px và desktop, lỗi RPC/mất phiên, cuộn tới tool sau load, job deep link và quay lại chat. UI dùng Tailwind responsive nhưng chưa xác minh trên browser thực tế.
4. Test mới dùng mock adapter, không chứng minh persistence hoặc CAS đồng thời; các mutation vẫn thuộc B4/workforce hiện hữu. Không có giao dịch SQL mới trong B6.
5. Lượt chạy độc lập chưa có nút đóng cảnh báo; mục lỗi biến mất khi có retry mới trong cùng agent/order/customer. Task đã retry không giữ cảnh báo failed run cũ. Không tự sửa trạng thái runtime khi đọc.
6. Danh sách/badge refresh mỗi 30 giây hoặc focus/Làm mới; chưa có push realtime. Các instance menu/panel đọc riêng, có thể lệch tối đa một nhịp polling. Việc chưa có assignee không nằm trong Của tôi.
