# UI1 · Audit giao diện tháng 12/2026

Đầu vào `8828be2`. Rà mã nguồn theo `inputs/design-skills-bundle.md` và `inputs/web-interface-guidelines.md` của lượt chạy; chưa có browser để đo layout/contrast thực tế. Không coi rà tĩnh là nghiệm thu 360/768/1280px.

## Mục tiêu và thiết kế trước khi sửa

Bạn có thể đặt việc, đọc giá, thanh toán và duyệt sản phẩm bằng cảm ứng hoặc bàn phím. Giữ Geist/Geist Mono và token hiện tại: ink #171717, ink-2 #525252, accent #5e5ce6, soft #f5f5f5, studio-dark #11120f, studio-lime #dfff57. Bảng dữ liệu giữ cấu trúc trên desktop, xếp từng đơn thành thẻ dưới 640px. Không thêm palette/font/dependency hoặc thay luồng nghiệp vụ.

```mermaid
flowchart LR
  Landing --> Signup --> Brief --> Quote --> Deposit --> Tracking --> Review
  Review --> Payment --> Delivery
```

Wireframe 360px: tiêu đề → hành động chính → bộ lọc cuộn nội bộ → thẻ [mã/tên → trạng thái → phụ trách → tiến độ → hạn]. Desktop 768/1280px giữ cột bảng. Copy xưng “bạn”; số tiền/ngày dùng helper vi-VN hiện có. Loading phải có nhãn, lỗi có hướng xử lý, rỗng có CTA/hint. Focus nhìn rõ cả trên nền sáng và tối; không thay tín hiệu trạng thái chỉ bằng màu.

## Phát hiện ban đầu

- P1 `src/workos/workos.css:57`: outline ở base bị utility outline-none ghi đè tại form/review/admin search. Cần quy tắc focus-visible dùng chung ưu tiên sau utilities.
- P1 `src/workos/legacy/screens/admin/AdminOrders.tsx:52`: bảng min-width 860px buộc cuộn ngang ở 360px; cần thẻ có nhãn từng giá trị.
- P1 `src/workos/legacy/screens/client/Dashboard.tsx:110`: row click thiếu ngữ nghĩa bàn phím; giữ liên kết thật và bỏ row click, bổ sung nhãn mobile.
- P1 `src/workos/legacy/screens/client/Revise.tsx:267`: Xóa là span click nằm trong button; textarea góp ý chưa có accessible name.
- P1 `src/workos/legacy/screens/client/Payment.tsx:14`: truncate che thông tin chuyển khoản dài; ảnh QR chưa giữ chỗ; chưa có thông báo rõ khi tải QR lỗi.
- P1 `src/workos/legacy/screens/Login.tsx:295`: summary đã có custom chevron nhưng cần chặn marker native ở CSS dùng chung để tránh hai mũi tên.

P0: chưa phát hiện blocker P0 qua rà tĩnh; chưa xác minh trình duyệt nên không khẳng định không còn P0.

## Kết quả sửa trong patch

Đã xử lý các P1 ban đầu: focus toàn cục ngoài layer; marker summary; primitive ResponsiveTable dùng cho đơn khách/admin; row dùng link thật; review có nút thêm ghim giữa bằng bàn phím, nhãn textarea, nút xóa riêng; payment xuống dòng và báo QR lỗi. Btn/Page dùng chung chịu nội dung dài; dialog chặn scroll chaining. Chưa đo bằng browser.

## Các màn còn lại và backlog

Các dòng dưới là phát hiện rà tĩnh, P1/P2 còn mở; focus dùng chung đã áp dụng cho toàn bộ màn.

| Màn / file (src/workos/legacy/) | Ưu tiên và nhận xét |
|---|---|
| screens/Landing.tsx:263 | P1: CTA điều hướng còn button; P2 kiểm contrast trên ảnh, sticky 360px và nhãn ngôn ngữ |
| screens/Login.tsx:155 | P2: kiểm contrast gợi ý, checkbox/label ở 360px; đã có loading/error và focus lỗi |
| screens/ResetPassword.tsx:53 | P2: kiểm form với bàn phím/zoom; đã có loading và lỗi |
| screens/Legal.tsx:20 | P2: kiểm văn bản chính sách dài, hover link; cả điều khoản/bảo mật/hoàn tiền có retry |
| screens/PublicReview.tsx:88 | P1: kiểm footer khi bàn phím ảo mở; đã có tọa độ nhập, loading/error/empty; P2 ảnh chưa có metadata kích thước |
| screens/client/Dashboard.tsx:110, Orders.tsx:29 | Đã đổi bảng thành thẻ <640; P2 kiểm 768px khi nhiều cột/mini stepper |
| screens/client/NewWork.tsx:25 | P2: kiểm tiêu đề gói dài, empty có link Trợ lý |
| components/CreateBriefQuote.tsx:79 | P1: focus trường lỗi đầu tiên; P2 liên kết help/error trong BriefFields cần đồng bộ mọi kiểu control |
| screens/client/Quotes.tsx:32 | P2: hàng báo giá wrap, cần kiểm brand dài và số tiền |
| screens/client/QuoteDetail.tsx:119 | P2: kiểm radio/consent và sticky tổng giá ở mobile; không đổi thanh toán |
| screens/client/Payment.tsx:14 | Đã bỏ cắt thông tin, báo QR lỗi; P1 còn xác nhận clipboard thực sự thành công |
| screens/client/OrderDetail.tsx:140 | P2: kiểm textarea Q&A, chuỗi timeline dài, trạng thái tải tệp |
| screens/client/Revise.tsx:225 | Đã thêm nút ghim bằng bàn phím; P1 còn thao tác khoanh vùng bằng bàn phím tương đương kéo |
| screens/client/Packages.tsx:32 | P1: bảng so sánh cần thẻ mobile |
| screens/client/Plans.tsx:81 | P1: sổ credit min-width 540 cần thẻ mobile |
| screens/client/Chat.tsx:130 | P1: kiểm accessible name composer và vùng live tin nhắn |
| screens/client/BrandKits.tsx:93 | P2: kiểm textarea dài, trạng thái upload/lỗi, contrast thông báo |
| screens/client/Account.tsx:1, screens/Profile.tsx:100 | P2: kiểm form hồ sơ và PendingWork ở 360px |
| screens/client/Onboarding.tsx:54 | P2: kiểm thông báo gửi chậm/checkbox trên mobile |
| screens/admin/AdminDashboard.tsx:47 | P2: kiểm tên khách dài trong KPI/list |
| screens/admin/AdminOrders.tsx:48 | Đã dùng thẻ có nhãn; P2 kiểm bảng 768px và số tiền lớn |
| screens/admin/AdminQuotes.tsx:45 | P1: bảng 760px cần thẻ, row click cần bỏ và giữ link |
| screens/admin/Finance.tsx:61 | P1: bảng giao dịch 760px cần thẻ; P2 biểu đồ contrast |
| screens/admin/Jobs.tsx:91 | Có thẻ mobile; P2 kiểm parity thông tin với bảng desktop |
| screens/admin/JobDetail.tsx:208 | P1: thêm label cho Q&A/prompt; P2 wrap số tiền/ngân sách |
| screens/admin/Approvals.tsx:21 | P2: kiểm sidebar chuyển 1 cột và thao tác duyệt ở 360px |
| screens/admin/Inbox.tsx:121 | P1: nhãn composer; P2 danh sách hội thoại và keyboard ảo |
| screens/admin/Customers.tsx:58 | P1: bảng 760px cần thẻ; P2 tên/email dài |
| screens/admin/Services.tsx:31 | P1: bảng dịch vụ cần thẻ; P2 đầu ra dài |
| screens/admin/ServiceDetail.tsx:69 | P2: kiểm số tiền vi-VN, cột tùy chọn dài |
| screens/admin/Reports.tsx:58 | P1: bảng 760px cần thẻ |
| screens/admin/Team.tsx:57 | P1: bảng 720px cần thẻ; P2 focus checkbox sr-only cần halo label |
| screens/admin/Settings.tsx:47 | P2: kiểm native select sáng và sticky save khi zoom |
| screens/admin/ModuleAgents.tsx:65 | P2: kiểm thẻ agent, tên và runtime dài |
| screens/admin/ResourceProducts.tsx:120 | P1: nhãn textarea mã coupon; P2 modal dài |
| screens/admin/Workflows.tsx:79 | P2: kiểm textarea chỉ dẫn dài và điều khiển bước |
| screens/admin/SpecialistHome.tsx:37 | P2: kiểm empty/hạn giao và tên đơn dài |
| screens/Resources.tsx:96 | P2: kiểm catalog/kho rỗng, lỗi/retry và giá vi-VN |
| screens/ModuleSales.tsx:68 | P2: kiểm terms/invoice/knowledge trong hub khách/admin |

## Checklist nghiệm thu còn cần

360/768/1280px: zoom 200%, tên/brand/email không khoảng trắng, số tiền lớn; keyboard Tab/Shift+Tab/Enter, focus sau modal, đọc table bằng VoiceOver; vùng chạm >=44px (CSS hiện có áp dụng dưới 768px, desktop chưa đồng nhất); sticky không che control khi mở keyboard. Đo contrast chữ nhỏ text-warn/text-ok trên nền sáng (P1), chưa thay token. Giữ light portal và dark landing; chưa có chế độ dark portal. Helper tiền/ngày hiện dùng vi-VN/Asia Ho Chi Minh; P2 rà nốt copy “tôi”, “comment”, “Capture” và định dạng trong module con. Không chứng minh mọi P0 đã hết qua rà tĩnh.

## UI2 · Thiết kế bổ sung trước khi sửa

Mục tiêu: bạn đọc bảng giá/sổ credit ở 360px không cuộn ngang, sửa brief bằng bàn phím và duyệt khi mở bàn phím ảo. Dùng ResponsiveTable hiện có; desktop giữ bảng, mobile là thẻ có nhãn. CTA điều hướng dùng liên kết; thanh CTA landing nằm trong luồng sticky, không đè nội dung. Footer duyệt nằm trong luồng để bàn phím không che ô nhập.

Wireframe: bảng → thẻ [tên → giá → cọc → ngày → vòng]; brief lỗi → focus control đầu tiên → mô tả lỗi; khoanh vùng → Thêm vùng → nhập X/Y/rộng/cao → góp ý. Clipboard có trạng thái đang chép/thành công/lỗi; chỉ xác nhận sau promise. Giữ trạng thái tải/rỗng/lỗi và nghiệp vụ hiện có.

```mermaid
flowchart LR
  Brief --> Validate{Hợp lệ?}
  Validate -->|Không| Focus[Focus trường lỗi đầu tiên]
  Validate -->|Có| Review[Xem lại và gửi]
  Region[Thêm vùng] --> Coordinates[Nhập tọa độ và kích thước] --> Comment[Góp ý]
```
