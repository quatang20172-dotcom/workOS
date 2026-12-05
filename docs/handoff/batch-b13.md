# B13 · Tài khoản & bảo mật — chờ Hark nghiệm thu

Đầu vào: HEAD `5c159a0`. Đã áp `batch-b13-partial.patch` trước khi sửa tiếp. Patch nộp là toàn bộ diff từ HEAD, gồm phần dở dang. Không tạo commit khi chưa qua gate.

## Đã triển khai

- `server/actions/accountSecurity.ts`, `actions/appAuth.ts`, `server/actions/appAuth.ts`: đổi mật khẩu sau xác thực lại server-side bằng email phiên; Supabase dùng client riêng không lưu session, local dùng scrypt. Mật khẩu mới 8–1024 ký tự, khác cũ. Admin cấp mật khẩu ngẫu nhiên 24 bytes, trả một lần; kiểm team.manage hoặc customers.read + settings.manage theo đối tượng, chỉ admin được reset admin.
- `server/collections/AccountSecurity.ts`, `account-security-policy.ts`, `Users.ts`, `lib/app-auth.ts`: bộ đếm 5 lần/15 phút và audit trong app_docs JSONB; khóa theo tài khoản trong process. mustChangePassword được giữ qua cập nhật profile thông thường; currentUser chặn nghiệp vụ cho đến khi đổi mật khẩu. Không ghi mật khẩu vào profile, audit, snapshot hay log.
- `server/local-backend.server.ts`: hỗ trợ updateUserById với password, tạo salt mới và chỉ lưu hash scrypt; không sửa payload-lite.
- `legacy/components/PasswordSecurity.tsx`, `legacy/screens/Login.tsx`, `legacy/App.tsx`, `legacy/nav.ts`, `screens/admin/Team.tsx`, `Customers.tsx`: form đổi mật khẩu, tab bao-mat, link footer nhân sự, màn bắt buộc đổi sau đăng nhập/tải lại trang, dialog cấp mật khẩu tạm và xóa khỏi state khi đóng. Quên mật khẩu hiển thị hướng dẫn liên hệ thật; đọc riêng supportContact từ StudioSettings. Chưa có liên hệ do Long quyết định: SUPPORT_CONTACT_TODO rỗng và comment TODO(Long). Không giả gửi email.
- `server/collections/DataRequests.ts`, `data-export-policy.ts`, `server/actions/dataRequests.ts`, `actions/dataRequests.ts`, `lib/payload.ts`, `server/registry.ts`: collection data-requests JSONB, xuất JSON có projection theo trường của hồ sơ/đơn/báo giá/credit/brand kit chính chủ; kiểm chủ sở hữu lại sau query, không xuất raw doc, thông tin nội bộ hoặc credential hệ thống. Ghi export done; yêu cầu xóa open, xem trạng thái riêng, đánh dấu done hoặc rejected với lý do bắt buộc. Không tự xóa tài khoản hay chứng từ.
- `legacy/components/AccountData.tsx`, `screens/client/Account.tsx`: tải JSON thật, xác nhận xóa hai bước (hiểu chính sách rồi nhập XÓA), trạng thái và làm mới. Giữ phần partial: switch thông báo lấy từ giá trị đã lưu, bỏ link Thương hiệu lạc và Đăng xuất thừa. `server/actions/snapshot.ts`, `legacy/store.tsx` giữ hợp đồng notifications.
- `server/actions/pendingWork.ts`, `lib/pending-work.ts`, `legacy/components/PendingWork.tsx`: loại Yêu cầu dữ liệu, chỉ người có cả hai quyền được nhận; nút xử lý/từ chối trong Inbox, refresh sau xử lý. Nav mở Inbox cho người có cặp quyền này.
- `src/test/acceptance/account-security.test.ts`: kịch bản registry + local backend thật, chỉ mock filesystem theo mẫu acceptance hiện hữu. Phủ mật khẩu cũ sai/ngắn/trùng/thành công và login mới, rate-limit đồng thời/hết cửa sổ, reset/permissions/admin target/flag/enforcement, mật khẩu tạm không lưu, xuất cô lập A/B và projection, yêu cầu xóa + pending + xử lý/từ chối, support contact và notifications.
- `legacy/components/PasswordSecurity.test.tsx`: test chặn nội dung khi buộc đổi, xác nhận mật khẩu và xóa input sau thành công, hiển thị mật khẩu tạm một lần. Cập nhật `copy-flows.test.tsx` theo luồng xóa thật và switch đã lưu; mock boundary trong `legacy-app-routing.test.tsx` để giữ test hash router độc lập.
- `docs/design/account-security.md`: luồng/wireframe đã có từ partial trước khi xây UI.

## Kiểm chứng thực tế

- Giải nén không tương tác vào thư mục mới bằng python3 -m zipfile vì không có unzip; HEAD đúng 5c159a0, áp partial sạch.
- Baseline bắt buộc theo hướng dẫn môi trường: `bun install && bun run test` dừng ngay ở `bun: command not found` (127), trước khi cài bất cứ thứ gì. Không tải package/tool, không có node_modules.
- Lệnh kiểm cuối `bun run test`, `bun run build:node`, `bunx tsc --noEmit` đều dừng vì thiếu executable. Không có Vitest/TypeScript/build thực sự chạy, không có kết quả pass. Chưa smoke local/browser/Supabase.
- Chỉ rà tĩnh và kiểm tra Git; `git diff --check` sạch; apply-check với index tạm khởi tạo từ HEAD thành công. Không sửa SQL/migration, file sinh tự động hay secret.

## Giới hạn và việc còn lại

1. Hark phải apply-check trên HEAD đích, chạy tsc, toàn bộ test, build:node, rà diff và smoke local trước khi commit/nghiệm thu. Các test mới chưa chạy nên có thể cần sửa type/runtime.
2. Smoke khách đổi mật khẩu → đăng xuất/login; admin reset khách seed → login bị buộc đổi kể cả reload/deep link; khách xuất JSON, gửi xóa hai bước; admin xem/đóng/từ chối trong Cần xử lý; khách B không thấy. Kiểm cả mobile, lỗi RPC và hành vi dialog.
3. Supabase thật chưa được thử, cần kiểm password sign-in, updateUserById và chính sách mật khẩu thực tế. Local adapter chỉ đổi hash; không thêm cơ chế thu hồi mọi phiên cũ. Cờ bắt buộc đổi chặn nghiệp vụ qua currentUser.
4. Auth và JSONB là hai lần ghi, không có transaction chung: reset ghi cờ/audit trước khi đổi credential để fail closed. Nếu provider/audit lỗi, admin có thể phải cấp lại; nếu đổi mật khẩu thành công nhưng ghi profile lỗi, dùng mật khẩu mới để đổi lại hoặc liên hệ Studio. UI không tuyên bố gửi email hay xóa dữ liệu.
5. Khóa chỉ trong process; bộ đếm JSONB giúp giữ cửa sổ sau reload nhưng không bảo đảm CAS giữa nhiều instance. Yêu cầu xóa được tái sử dụng nếu có open khi đọc; gửi/đóng đồng thời nhiều instance vẫn có thể ghi trùng hoặc last-writer-wins. Không cần SQL theo phạm vi hiện tại, không thêm migration.
6. Export là dữ liệu JSON theo projection, không gồm binary upload, lịch sử hội thoại, credential, audit, ghi chú nội bộ hay mọi trường vận hành thô. Request export done ghi nhận server đã tạo dữ liệu; không chứng minh trình duyệt lưu file thành công.
7. Long còn cần điền supportContact trong StudioSettings khi chốt Zalo/email. Chưa bổ sung trình sửa contact vào màn Settings; giá trị đọc từ JSONB đã cấu hình, nếu chưa có dùng hướng dẫn chung.
