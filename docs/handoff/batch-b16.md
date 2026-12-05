# B16 · Luồng Đặt việc — chờ Hark nghiệm thu

Đầu vào vòng 3: master `cbd771b`, từ `workos-cbd771b.zip`. Khôi phục `batch-b16-partial.patch` (nền `f76c6ac`) bằng `git apply --3way`. Xung đột duy nhất tại `legacy/App.tsx`: giữ OrderDetail nhận tab của B17 (bao gồm alias duyệt/sửa), bổ sung tab Việc qua chat của B16. Giữ thay đổi B18 về quản trị dịch vụ; không sửa màn hình admin. Patch đầy đủ so với `cbd771b`, gồm cả file mới. Chưa commit, chưa nghiệm thu.

## Thay đổi và lý do

Các đường dẫn dưới đây tương đối với `src/workos/`, trừ `docs/` và `src/test/`.

- `legacy/screens/client/NewWork.tsx`: một trang chọn gói/dịch vụ đang bán → brief → liên kết báo giá. Không có gói vẫn hiện dịch vụ lẻ; deep link gói tắt không mở form. Dùng Stepper B14 export từ `legacy/ui.tsx`; bỏ file Stepper trùng trong partial, không sửa ui.tsx.
- `legacy/components/CreateBriefQuote.tsx`: callback `onCreated` tùy chọn để NewWork hiện bước báo giá; giữ hành vi điều hướng cũ cho nơi gọi khác. Gửi mã dịch vụ và brief qua persistQuote; server B3/B8 tiếp tục sở hữu snapshot và giá, không nhận snapshot tự dựng từ browser.
- `legacy/App.tsx`, `legacy/router.ts`: mount NewWork trong hash router, nhận `/app/dat-viec/<code>` và `?goi=<code>`. Giữ PasswordBoundary, PasswordPage, tab bảo mật của B13.
- `legacy/nav.ts`, `legacy/App.tsx`: bổ sung nhỏ tab khách Đơn hàng › Việc qua chat và mở selectedId. HEAD zip thực tế chỉ có tab này ở phía admin; cần nối phía khách để không mất đường xem WorkRequests khi gỡ khỏi Chat. Không sửa component WorkRequests.
- `legacy/screens/client/Chat.tsx`: lời chào, ba gợi ý chỉ điền composer, chip mở/đóng brief, hội thoại toàn chiều cao, input file dùng thuộc tính hidden, giữ nút gặp nhân viên và yêu cầu dữ liệu B13.
- `legacy/screens/client/Dashboard.tsx`: CTA Đặt việc mới, thẻ hồ sơ thiếu ngành/SĐT, tối đa ba đơn với Stepper B14, bỏ khối Tổng kết trùng số; giữ PendingWork và các việc thanh toán/báo giá.
- `legacy/screens/client/Orders.tsx`: CTA Đặt việc mới về trang đặt việc.
- `legacy/components/ProfileForm.tsx`, `legacy/screens/client/Account.tsx`, `legacy/screens/client/Onboarding.tsx`: field hồ sơ dùng chung, lưu bằng updateAppProfile; giữ AccountData và cấu hình thông báo B13. Tên doanh nghiệp lấy businessName, tránh dùng tên cá nhân làm tên thương hiệu. Hoàn tất onboarding đến gói gợi ý đang bán hoặc trang chọn chung; Bỏ qua vẫn có.
- `lib/app-auth.ts`, `server/collections/Users.ts`, `server/actions/appAuth.ts`, `actions/appAuth.ts`, `server/actions/snapshot.ts`, `legacy/store.tsx`: cờ onboarded bền vững; tài khoản mới false, lưu hồ sơ hoặc Bỏ qua thành true; profile cũ thiếu cờ giữ fallback theo tên. Giữ toàn bộ export/action bảo mật B13. Không cần SQL vì field nằm trong app_docs JSONB.
- `docs/design/sme-packages.md`: ghi luồng, wireframe và trạng thái B16.

## Test đã viết, chưa chạy

- `legacy/screens/client/NewWork.test.tsx`: không gói vẫn chọn dịch vụ lẻ, gói tắt không chọn, submit brief gói và liên kết báo giá, lỗi giữ form.
- `legacy/screens/client/Chat.test.tsx`: ba gợi ý chỉ điền, gửi khi bấm Gửi, file picker hidden, đóng/mở brief, không có Giao việc/JSON.
- `legacy/screens/client/ProfileFlow.test.tsx`: Account lưu field dùng chung qua updateAppProfile; onboarding đến gói bật/fallback gói tắt; Bỏ qua persist trước điều hướng; lỗi lưu giữ màn hình.
- `src/test/acceptance/cross-role.test.ts`: bổ sung khách mới onboarded=false → lưu hồ sơ → true → tạo báo giá gói → đọc snapshot. Kiểm Bỏ qua, vô danh và admin. Tái dùng fixture local backend/registry B7 và test B8 sẵn có kiểm snapshot giá/đầu ra bất biến, gói tắt, chuyển điều khoản sang đơn.

## Kiểm chứng và giới hạn

- Giải nén không tương tác vào thư mục mới `/workspace/b16` bằng Python vì không có unzip. Tiến trình chạm timeout 60 giây; repo đọc được, HEAD đúng `cbd771b`, Git status ban đầu sạch.
- Vòng 3 không cài hoặc tải package/tool, không tạo node_modules. Không chạy test, typecheck, lint, build hay smoke local/browser; Hark thực hiện các cổng này. Không có kết quả pass để báo.
- Đã xuất patch ngay sau khi áp partial và làm mới sau khi xử lý xung đột. `git diff --check` sạch; `git apply --cached --check` trên index tạm đọc từ HEAD `cbd771b` thành công. Không còn marker xung đột tại App.tsx. Đây chỉ là kiểm tra Git, không thay thế cổng kiểm ứng dụng.
- Chỉ rà tĩnh mã, xung đột và diff; kiểm chứng Git ghi trong file outputs bàn giao. Không sửa SQL/migrations, engine, file sinh hay secret. Không khởi tạo gói production hoặc gọi tích hợp ngoài.

## Hark cần làm

1. Áp patch từ cbd771b; chạy đầy đủ apply-check, tsc, toàn bộ test, build:node, rà diff và smoke local trước khi commit. Test mới chưa thực thi nên vẫn có rủi ro type/runtime.
2. Smoke đăng ký khách mới có tên → onboarding một lần → gói đang bán → brief thật → bước báo giá → chi tiết; reload xác minh cờ bền vững. Thử Bỏ qua và lỗi RPC.
3. Thử không có gói, gói tắt qua deep link, chỉ có dịch vụ lẻ, danh mục rỗng, query goi và đường dẫn mã gói; thử keyboard/mobile, chiều cao Chat, brief drawer và gợi ý không tự gửi.
4. Kiểm B17: các tab chi tiết đơn, alias sửa/bản nháp sang duyệt và danh sách báo giá; kiểm B18 trang quản trị dịch vụ vẫn nguyên. Kiểm B13: đổi mật khẩu bắt buộc/tab Mật khẩu, thông báo, xuất/xóa dữ liệu; kiểm tab Việc qua chat của khách và admin không đổi quyền.
5. Việc production “Khởi tạo 3 gói SME” chỉ làm sau khi anh Long đồng ý. Agent không thực hiện thao tác này.
