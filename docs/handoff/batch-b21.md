# B21 · Cài đặt và Nhân sự — chờ Hark nghiệm thu

Đầu vào: workos-12ac480.zip, HEAD 12ac480. Giải nén không tương tác vào thư mục mới /workspace/wk-b21 bằng Python, chờ lệnh hoàn tất. Không tạo commit khi chưa qua gate.

## Thay đổi và file

Các đường dẫn src dưới đây tương đối với src/workos/.

- legacy/components/SettingsLayout.tsx: layout dùng hub hash router hiện hữu và StickySaveBar có lý do nút lưu bị khóa.
- legacy/screens/admin/Settings.tsx: chia Doanh nghiệp, Thanh toán, Thông báo, AI & chi phí; thêm MST, liên hệ hỗ trợ, mặc định thông báo; giữ action/payload cũ và mở rộng trường tùy chọn. Bỏ khối menu lặp và đăng xuất trong nội dung; xác nhận trước khi đưa tất cả mục về mặc định; giữ nháp khi RPC lỗi; link Mở Studio AI.
- legacy/App.tsx, legacy/nav.ts: thay đổi cục bộ để mount SettingsLayout, truyền mục đang chọn, khai báo năm mục con; giữ alias nhan-su và thêm tương thích cai-dat/chung. Người có custom team.manage được thấy mục Nhân sự.
- legacy/screens/admin/Team.tsx: một nút Mời chọn hai loại, chỉ hiện khi có team.manage; nhóm quyền gập/mở, mã ở tooltip; hàng có số quyền và dạng 0/8 việc. Sửa lỗi cũ tạo nhân sự bằng ID giả: tài khoản mới không gửi id. Mật khẩu chỉ hiển thị sau khi tạo thành công rồi xóa khi đóng.
- legacy/components/AgentOperatorInvite.tsx, legacy/lib/temporary-password.ts: dùng nguyên inviteAgentOperator, tự sinh mật khẩu bằng Web Crypto; chỉ hiện một lần sau thành công; chặn đóng modal khi đang ghi. Giữ danh sách và khóa/mở operator trong modal.
- legacy/store.tsx, server/actions/snapshot.ts: thêm kiểu tùy chọn cho các trường mới; store có mặc định tương ứng.
- server/actions/staff.ts, server/collections/StudioSettings.ts: lưu trường mới trong global studio-settings qua quyền settings.manage hiện hữu. supportContact đã được luồng Quên mật khẩu B13 đọc; không thay đổi luồng B13.
- server/collections/Users.ts: hook lấy mặc định thông báo khi tạo khách mới, không đổi khách hiện tại; dữ liệu global cũ dùng fallback true/true/false. Không kết nối hay tuyên bố đã gửi thông báo thực.
- Test mới: legacy/screens/admin/Settings.test.tsx, Team.test.tsx; server/actions/settings-b21.test.ts; server/collections/notification-defaults-b21.test.ts. Bổ sung legacy/nav.test.ts cho URL và custom quyền.

## Kiểm chứng và giới hạn

- Đã viết test theo mẫu Vitest có sẵn; chưa chạy test, typecheck, build hoặc smoke. Kiểm tra executable không tìm thấy Bun; không cài package/tool, không tạo node_modules.
- git diff --check ở lần kiểm trước không có lỗi; không coi đây là bằng chứng typecheck/test/build.
- Patch được xuất ngay sau nhóm sửa đầu và cập nhật sau từng nhóm, gồm file mới nhờ git add -N.
- Không sửa SQL/migration, engine payload-lite, file sinh tự động hay secret; không cần đề xuất SQL.
- Zip không có work/plans/runtime-admin-upgrade.md; không thực hiện RA2 hay thay đổi agent/runtime. Hark cần kiểm việc ghép với batch RA2 và các batch song song.
- Mật khẩu sinh tại browser để truyền vào hợp đồng action hiện hữu; chỉ ở state component, không lưu browser storage. Không bổ sung cơ chế bắt đổi mật khẩu vào action mời cũ trong batch này.
- Chuyển từ Cài đặt sang Nhân sự sẽ unmount nháp Cài đặt chưa lưu; cần lưu trước khi chuyển sang Nhân sự. Chuyển giữa bốn mục dùng Settings giữ state nháp.

## Hark cần chạy

1. git apply --check trên HEAD đích, tsc, toàn bộ Vitest và build:node; rà diff trước khi commit feat/b21.
2. Smoke admin: đổi cọc/lưu/reload; MST và hỗ trợ xuất hiện đúng ở Quên mật khẩu; xác nhận/hủy mặc định; lỗi RPC giữ nháp; mở đủ năm URL và hai alias.
3. Smoke Mời hai loại: đúng trường, RPC thật tạo tài khoản, mật khẩu chỉ xuất hiện sau thành công và biến mất khi đóng; thử email trùng, mất mạng, đóng khi đang ghi. Kiểm đăng nhập tài khoản đã tạo và chính sách mật khẩu tạm hiện hữu.
4. Smoke specialist không team.manage, custom team.manage, gập/mở quyền và tooltip; khách mới nhận mặc định thông báo, khách hiện tại giữ lựa chọn riêng; kiểm desktop/mobile và bàn phím.

Chưa có kết quả pass và chưa nghiệm thu B21. Hark cần xử lý mọi lỗi gate trước khi commit.
