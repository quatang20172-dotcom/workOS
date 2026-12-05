# B12 · Tiếng Việt nhất quán — chờ Hark nghiệm thu

HEAD đầu vào: `f9534f7`. Patch: `batch-b12.patch`, gồm file mới qua `git add -N`. Chưa tạo commit vì chưa chạy được cổng kiểm.

## File và lý do

- `docs/design/glossary-vi.md`: bảng thuật ngữ, xưng hô, định dạng tiền/ngày và empty state.
- `src/workos/legacy/App.tsx`: chuyển loại yêu cầu riêng tư vào Chat; nhãn Ctrl K/⌘K theo hệ điều hành.
- `src/workos/legacy/components/AgentCostReport.tsx`: nhãn chi phí trung tính và số dư nhà cung cấp chưa đồng bộ.
- `src/workos/legacy/components/AiFeedbackPanel.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/components/CreateBriefQuote.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/components/ModuleWorkspace.tsx`: thống nhất title và aria-label nút Làm mới.
- `src/workos/legacy/components/OperationsReport.tsx`: thống nhất aria-label Hoạt động thực tế.
- `src/workos/legacy/copy-flows.test.tsx`: test phân nhánh credit, mở yêu cầu riêng tư, nháp Chat không tự gửi, onboarding cá nhân và tên doanh nghiệp trùng tên người.
- `src/workos/legacy/copy.test.ts`: quét AST chuỗi JSX/props/literal/template; mẫu cấm dùng biên Unicode; có test tự kiểm bộ dò.
- `src/workos/legacy/lib/catalog.ts`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/lib/intake.ts`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/Landing.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/Login.tsx`: giữ một H1, tiêu đề giới thiệu thành H2.
- `src/workos/legacy/screens/ModulePartners.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/ModuleSales.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/Resources.tsx`: empty state khách/công khai không nhắc quản trị; hướng dẫn thêm sản phẩm chỉ cho admin.
- `src/workos/legacy/screens/admin/AdminDashboard.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/admin/Customers.tsx`: truyền ngữ cảnh staff cho drawer Thương hiệu.
- `src/workos/legacy/screens/admin/Finance.tsx`: bỏ thuật ngữ LLM theo tầng và tên công cụ nội bộ.
- `src/workos/legacy/screens/admin/Inbox.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/admin/Jobs.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/admin/Settings.tsx`: bỏ mã D1/D2/D10, hint nghiệp vụ.
- `src/workos/legacy/screens/admin/Team.tsx`: mã quyền vào title; số quyền/số việc dùng kiểu chữ thường.
- `src/workos/legacy/screens/client/Account.tsx`: căn cứ pháp luật theo issue; bỏ xác nhận cục bộ/72 giờ, mở Chat bằng hai mã yêu cầu cố định.
- `src/workos/legacy/screens/client/BrandKits.tsx`: prop staff điều khiển empty state, độc lập với quyền readOnly.
- `src/workos/legacy/screens/client/Chat.tsx`: copy brief và câu soạn sẵn có thể sửa; khách tự bấm gửi.
- `src/workos/legacy/screens/client/Dashboard.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/client/Onboarding.tsx`: đọc businessName thật, ngành để trống khi chưa lưu.
- `src/workos/legacy/screens/client/OrderDetail.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/client/Packages.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/client/Payment.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/screens/client/Plans.tsx`: phân biệt chưa nạp và đã dùng hết; tên số dư/gói tháng.
- `src/workos/legacy/screens/client/QuoteDetail.tsx`: chuẩn hóa copy hiển thị theo glossary, không đổi key/enum.
- `src/workos/legacy/store.tsx`: copy hội thoại/thông báo; giữ businessName riêng từ snapshot.user để onboarding không lấy tên hiển thị thay thế.

- `docs/handoff/batch-b12.md`: bàn giao kết quả và giới hạn kiểm chứng.

## Quyết định và phạm vi

- Giữ hash router và luồng RPC hiện hữu; không đổi luật nghiệp vụ, SQL, migration, file sinh hoặc secret. Không cần đề xuất SQL.
- Hai nút quyền riêng tư cùng chữ hiển thị, có aria-label phân biệt xuất/xóa; URL chỉ mang mã cố định, không chứa dữ liệu cá nhân. Câu soạn sẵn không tự gửi hoặc ghi nhận yêu cầu. B13 vẫn cần triển khai quy trình ghi nhận/xử lý thật.
- businessName lấy từ snapshot.user đã có, đưa vào Customer cục bộ để không đoán bằng so sánh tên doanh nghiệp/tên người; tên hiển thị các nơi khác giữ hợp đồng cũ.
- Ngành đã lưu vẫn được giữ; tài khoản chưa có ngành thấy “Chọn ngành”.
- Không sửa nội dung người dùng/AI trả về hoặc dữ liệu đã lưu. Tên người trong dữ liệu mẫu không bị đổi thành đại từ. Chỉ sửa copy hệ thống.
- BriefFields.test và acceptance không có assert chuỗi bị thay nên không sửa. Test mới được viết theo Vitest/Testing Library hiện hữu.

## Kiểm chứng thực tế

- Giải nén Python không tương tác vào thư mục mới; đọc AGENTS, AI_HANDOFF, roadmap và docs/handoff.
- Bun không có. Lệnh baseline bắt buộc `bun install && bun run test` dừng ngay ở `bun: command not found` (127), trước mọi cài đặt. Không cài gói/công cụ hoặc tạo node_modules.
- Các lệnh kiểm cuối `bun run test`, `bunx tsc --noEmit`, `bun run build:node` đều dừng ở thiếu executable (127). Không có test/typecheck/build pass để báo; chưa smoke browser.
- Chỉ rà tĩnh mã nguồn, quét mẫu cấm trong các file production thuộc phạm vi test, git diff whitespace và kiểm áp patch bằng index tạm. Kết quả Git và scan cuối ghi trong comment bàn giao; không thay thế cổng kiểm.

## Hark còn phải làm

1. Áp patch trên HEAD f9534f7, chạy tsc, toàn bộ Vitest, build:node, rà diff, rồi smoke local admin/khách trước khi commit.
2. Smoke 0 credit chưa nạp / nạp rồi dùng hết, Settings, Finance, Kho công khai/khách/admin, drawer Thương hiệu với staff được sửa và chỉ xem, tooltip quyền.
3. Smoke hai nút quyền riêng tư → Chat đúng nháp, có thể sửa và không tự gửi; đổi loại yêu cầu khi Chat đang mở. Kiểm onboarding cá nhân/doanh nghiệp cùng tên, ngành chưa chọn, Login một H1, Ctrl K/⌘K và nhãn Làm mới.
4. Rà copy động từ server/dữ liệu cũ riêng khi smoke: bộ quét B12 kiểm copy mã nguồn, không lọc hoặc viết lại dữ liệu đã lưu.

Không có câu hỏi credential/SQL chờ Long. Batch chưa nghiệm thu; mọi test mới còn rủi ro cho đến khi Hark chạy.

## Hark gate fixes (2026-12-05)

- copy-flows.test: removed unsupported `exact` option from getByRole (tsc).
- From the B11 production walkthrough: customer dashboard shows the assistant's pending questions only when there are some (no "(0)" box next to the to-do count); Vietnamese `FileInput` replaces native file inputs (BriefFields, BrandKits, OrderDelivery, ResourceProducts); staff labels "Máy chạy AI hoạt động", "Trợ lý AI đang bật", "Token đã dùng tháng này", "Bảng cột"; alias `#/app/viec-cua-toi` → `#/app/don-hang`; global search matches menu pages/tabs, service names and is accent-insensitive; hub name is the page h1 and screen titles inside a hub render as h2; clearer shop-portal error for customers without a shop.
