# B22 · Cổng phụ và trang công khai — chờ Hark nghiệm thu

Đầu vào vòng tiếp tục: `workos-12ac480.zip`, HEAD `12ac480`. Đã áp partial từ `cbd771b` bằng `git apply --3way`; lần đầu Git từ chối index stat sau giải nén, làm mới index rồi áp sạch, không có xung đột nội dung. Patch nộp là toàn bộ diff từ `12ac480`, giữ nguyên B19 Finance. Đã xuất ngay sau khi áp partial và cập nhật sau mỗi bước. Chưa tạo commit.

## Thay đổi

- `legacy/screens/Login.tsx`: nội dung riêng cho sáu cổng, đúng một H1; giới thiệu đối tác và tài khoản mời; gom liên kết cổng khác bằng details/summary, loại liên kết tự trỏ. Giữ hỗ trợ Quên mật khẩu B13. Prop portal partner/shop-staff chỉ dùng cho giao diện; vẫn xác thực và điều hướng theo vai trò server trả về.
- `legacy/App.tsx`: chỉ sửa cục bộ route đăng ký để đặt việc, cổng đối tác, chặn cổng nhân viên trước đăng nhập và truyền ý định đặt việc vào onboarding. Đăng ký từ landing đi /app/bat-dau/dat-viec để vẫn mở onboarding dù snapshot đã có tên; hoàn tất/bỏ qua mới về /app/dat-viec. Tài khoản khách đã tồn tại đăng nhập đi thẳng /app/dat-viec, router vẫn kiểm onboarded. Không sửa nav/store/ui.
- `legacy/screens/ModulePartners.tsx`: dùng HubPage với ba tab Việc đang mở · Việc của tôi · Thanh toán; giữ URL cũ (thu-nhap), hồ sơ là liên kết riêng, không đổi workflow/quyền/RPC. Đăng xuất trở về cổng đối tác.
- `legacy/screens/ModuleShopStaff.tsx`: khi đã đăng nhập mà tải lỗi, cho thử lại/đổi tài khoản; đăng xuất về đúng cổng nhân viên. Thông báo chưa được thêm vẫn do server kiểm membership sau xác thực.
- `legacy/screens/Resources.tsx`: kho công khai trống không gợi ý quản trị, không có CTA lạc sang chat; ẩn tab/bộ lọc/liên kết mua khi không có dữ liệu, giữ lối vào tài nguyên đã mua. Phân biệt lỗi tải với rỗng và có thử lại.
- `legacy/screens/Landing.tsx`: tối đa sáu khối đúng thứ tự Hero → Cách làm việc → Gói trọn gói (nếu có) → Duyệt bởi người → Bảng giá dịch vụ → CTA. Bỏ eyebrow hero, marquee nhân đôi và khối agent/FAQ ngoài phạm vi. Gói lấy từ activeServices/catalog đang bán, tên/mô tả đã hydrate và giá hiện tại; không dùng gói mẫu làm dữ liệu đang bán. Ẩn link kho khi không có tài nguyên hoặc tải lỗi. CTA Đặt việc dẫn tới đăng ký rồi /app/dat-viec. Nhãn hình hero ghi rõ minh họa.
- `legacy/screens/client/Onboarding.tsx`: khi đến từ CTA đặt việc, hoàn tất/bỏ qua quay về /app/dat-viec; luồng thông thường giữ đích thương hiệu.
- `legacy/components/Artwork.tsx`: nhãn tiếng Việt, role img và ghi rõ hình minh họa; tên thương hiệu rỗng có fallback; dịch vụ/phiên bản không hợp lệ (kể cả số lẻ, NaN, Infinity) có trạng thái trống rõ ràng, không giả là tệp thật. Component SVG không tải dữ liệu/ảnh từ mạng nên không có lỗi HTTP cần retry.

Các đường dẫn legacy ở trên nằm dưới `src/workos/`. Không sửa ShopInvoices/ModuleAgentConsole vì cơ chế đăng nhập/đọc dữ liệu ở hai màn này được giữ nguyên; đã đọc để đối chiếu cổng.

## Test đã viết, chưa chạy

- `src/test/legacy-app-routing.test.tsx`: cổng chưa đăng nhập, nhân viên đã đăng nhập chờ server kiểm membership, đăng ký với orderIntent và onboarding tường minh kể cả tên đã có.
- `docs/design/batch-b22-portals.md`: luồng, wireframe, trạng thái và accessibility trước phần sửa tiếp.
- Login.test.tsx: lặp sáu cấu hình portal, đúng một H1, năm liên kết khác và không tự trỏ; quên mật khẩu B13; đăng ký đặt việc và vai trò Studio từ server.
- Landing.test.tsx: kho gói rỗng ẩn khối; chỉ gói active với giá hiện hành; tối đa sáu khối/thứ tự; CTA trước/sau đăng nhập; lỗi kho công khai.
- Resources.test.tsx: kho rỗng kể cả phiên Studio không lộ hướng dẫn quản trị; lỗi tải và retry.
- Artwork.test.tsx: bốn dịch vụ có nhãn minh họa, thương hiệu rỗng và dữ liệu phiên bản không hợp lệ.
- Onboarding-order.test.tsx: hoàn tất/bỏ qua đi đặt việc và giữ đích luồng thường.
- `src/test/login-destination.test.ts`: bổ sung vai trò shop → /nv. Không thay đổi hàm loginDestination hoặc hợp đồng xác thực server.

## Kiểm chứng và giới hạn

- Giải nén không tương tác bằng timeout 400 python3 -m zipfile vào thư mục mới /workspace/wk; lệnh hoàn tất thành công, HEAD đúng 12ac480.
- Không có Bun/bunx trong sandbox. Lệnh baseline bắt buộc từ hướng dẫn môi trường `bun install && bun run test` dừng ngay ở `bun: command not found` (127), không cài hay tải gói/công cụ, không tạo node_modules. Lệnh kiểm cuối bun run test và bun run build:node cũng dừng ở bun: command not found (127); bunx tsc --noEmit dừng ở bunx: command not found (127). Không có Vitest/typecheck/build thực sự chạy; không có kết quả pass để báo.
- git diff --check sạch; apply-check bằng index tạm dựng từ HEAD 12ac480 được kiểm riêng trên patch cuối. Đây chỉ là kiểm tra Git, không thay thế gate.
- Chưa smoke trình duyệt, local mode hoặc Supabase. Không sửa SQL/migrations, file sinh, server, secret hay tích hợp ngoài. Không cần đề xuất SQL.
- Ý định đặt việc đi trong hash route, không lưu thông tin đăng nhập/khách hàng vào browser storage. Luồng xác nhận email ngoài trang hoặc bắt buộc đổi mật khẩu vẫn theo B13; chưa bổ sung return-to xuyên qua các luồng đó. Hark cần thử các trường hợp này nếu nghiệm thu trên Supabase yêu cầu xác nhận email.

## Hark còn phải làm

Áp patch trên HEAD đích; chạy apply-check, tsc, toàn bộ Vitest, build:node, rà diff và smoke local trước khi commit. Smoke cả sáu cổng lúc chưa đăng nhập, tài khoản chưa có membership, partner tabs/hồ sơ/chi tiết/giao bài/thanh toán, kho rỗng và lỗi mạng, landing → đăng ký → onboarding → đặt việc (cả bỏ qua), vai trò admin từ cổng khách, mobile và keyboard.

## Phần hoàn thiện vòng tiếp tục

Đã rà đủ phạm vi B22 và Artwork, bổ sung lỗi bỏ qua onboarding do tên đăng ký, dữ liệu mô tả gói hiện hành, tên nút Đặt việc cho trình đọc màn hình khi mobile chỉ hiện icon, ẩn lời chào mua/CTA khám phá khi kho trống. Không có yêu cầu SQL hoặc credential đang chờ. Phần còn lại là gate và smoke của Hark; chưa tuyên bố batch đã nghiệm thu.
