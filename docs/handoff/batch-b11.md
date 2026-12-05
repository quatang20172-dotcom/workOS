# B11 · Gọn điều hướng theo vai trò — chờ Hark nghiệm thu

HEAD đầu vào: 520335a. Patch: batch-b11.patch. Chưa tạo commit; chưa báo nghiệm thu.

## File và thay đổi

- src/workos/legacy/nav.ts: nguồn menu, tab/component/quyền, bộ lọc vai trò, mobile tabs, nhận diện slug cố định, alias giữ ID phụ, routeHash và ROUTE_PERMISSION dẫn xuất. Thuần, chỉ import type DB từ store.
- src/workos/legacy/router.ts: normalize alias khi đọc hash; location.replace không thêm bước lịch sử.
- src/workos/legacy/App.tsx: shell dùng menuFor/mobileTabsFor; chọn tab theo URL, replace tab mặc định theo quyền, NoAccess cho tab bị cấm; giữ chi tiết Jobs/Customers/Inbox và /sua; bọc màn cũ bằng hub. Badge chỉ đếm hành động, bỏ tổng khách/tổng việc đang chạy; xóa tìm kiếm khi route đổi; CTA về /app/dat-viec. Tiện ích khách lấy xác nhận qua RPC getResourceStorefront/getModules hiện có, lỗi thì không mở tiện ích chưa xác nhận.
- src/workos/legacy/ui.tsx: CountBadge ẩn khi 0, SectionTabs dùng link URL/aria-current, HubPage dùng PageHead. PageHead thêm level tùy chọn; mặc định giữ h1 hiện có.
- src/workos/legacy/screens/admin/Inbox.tsx, screens/client/Account.tsx: bỏ PendingWork.
- src/workos/legacy/screens/client/Dashboard.tsx: đặt PendingWork sau lời chào và đổi CTA Đặt việc mới.
- src/workos/legacy/screens/admin/Jobs.tsx: prop mine để shell chọn bộ lọc Của tôi ban đầu cho chuyên viên; không viết lại nội dung màn.
- src/workos/legacy/nav.test.ts: menu bốn vai trò/custom permissions/mobile, tiện ích, aliases/ID và phân biệt slug.
- src/workos/legacy/ui-navigation.test.tsx: badge zero/positive, URL/aria-current tab, heading.
- src/test/legacy-app-routing.test.tsx: mock màn con để kiểm shell thật, alias duyệt/AIS-1, NoAccess, chi tiết, tab finance mặc định, reset search, CTA và Plans.
- src/test/app-routing.test.tsx: bổ sung hợp đồng alias duyệt vào hub hiện có; giữ test TanStack root.
- docs/design/navigation-b11.md: ghi quyết định bố cục và nguồn IA.

## Quyết định và giới hạn

- Zip không có work/plans/ia-proposal-2026-12.md; dùng bảng và phạm vi trong issue NIKE-17.
- Theo phạm vi triển khai cụ thể: Studio có agent/ket-noi; Cài đặt có chung/nhan-su; Tài chính có tong-quan/bao-cao. Không dựng tab lịch sử/bộ nhớ/chi phí AI hay tab tài khoản B13 chưa có màn độc lập. Gói SME tạm dùng Services. /sua giữ nguyên cho B17.
- Hub giữ h1 của màn con, dùng nhãn hub h2; riêng tab PendingWork có PageHead h1. Không sửa heading hay layout bên trong màn cũ. Inbox vẫn giữ chiều cao viewport hiện có, cần smoke độ cuộn khi thêm thanh tab.
- Badge Việc chờ là mục có responsible khớp userId; mục chưa có người phụ trách vẫn xuất hiện trong panel nhưng không được tính là của tôi. Panel vẫn có bộ lọc Của tôi hiện có.
- Tiện ích khách được kiểm lại khi shell mount hoặc đổi khách; chưa push realtime khi admin bật agent/thêm sản phẩm ở cửa sổ khác.
- Badge điều khoản/lead dùng snapshot legacy hiện có; không thêm server projection ngoài phạm vi. Không khẳng định dữ liệu legacy đã được đồng bộ với mọi thay đổi ở module.
- Hook việc chờ vẫn polling theo thiết kế B6; shell, hub Cần xử lý và panel có instance riêng, có thể lệch một nhịp polling.
- Acceptance B7 không thay: assertions route backend cũ vẫn được giữ vì alias không thay output server.
- Không sửa server/actions, SQL/migration, file sinh tự động hoặc secret. Không cần credential hay đề xuất SQL.

## Kiểm chứng thực tế

- Giải nén không tương tác vào thư mục mới bằng Python vì thiếu unzip; đã đọc hướng dẫn repo/bàn giao.
- Baseline bắt buộc bun install && bun run test dừng ngay ở bun: command not found (127), trước mọi cài đặt. Không tải/cài package/tool, không tạo node_modules.
- Lệnh kiểm cuối bun run test và bun run build:node đều bị chặn bởi bun: command not found (127); bunx tsc --noEmit bị chặn bởi bunx: command not found (127). Không có test/typecheck/build thực sự chạy hoặc kết quả pass.
- Chỉ rà tĩnh mã nguồn và Git; không chạy lint, smoke browser, server hay tích hợp thật.
- git diff --check sạch. git apply --cached --check với index tạm đọc từ HEAD 520335a thành công; không thay index/worktree gốc để kiểm patch.

## Hark còn phải làm

1. git apply --check trên HEAD đích, tsc --noEmit, toàn bộ Vitest và build:node; sửa hoặc phản hồi lỗi trước khi commit.
2. Rà diff và smoke admin đủ 8 mục/các tab; alias duyệt, trung-tam-agent, bao-cao, nhan-su; tab thiếu quyền và tài khoản tùy chỉnh.
3. Smoke khách 6 mục, tiện ích có/không dữ liệu, CTA sidebar/mobile/dashboard, Tổng quan có PendingWork, Tài khoản không có và có tab Gói tháng; quote detail, order /sua còn mở.
4. Smoke specialist Của tôi, finance chỉ tab Đơn; mobile 360px, nút Back, ID sâu Inbox/đối tác/tool, đổi tab nhiều lần và search reset.
5. Chỉ commit/đánh dấu hoàn thành khi đủ cổng kiểm của issue. Không có câu hỏi nghiệp vụ/credential đang chặn.
