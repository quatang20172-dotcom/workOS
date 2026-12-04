# B8 · Kho gói công việc SME — chờ Hark nghiệm thu

HEAD đầu vào: `8fa1ae4`. Không tạo commit khi chưa qua cổng kiểm. Patch: `batch-b8.patch`.

## Thay đổi và file

- `src/workos/lib/sme-packages.ts`: ba gói, đầu ra, thành phần, skill/quyền cần, giá/cọc, SLA, vòng sửa, gợi ý ngành/mục tiêu và hàm snapshot sao chép độc lập.
- `src/workos/lib/brief-templates.ts`: fallback brief gói từ B3; gộp theo key để không hỏi trùng goal/audience/brand_kit/reference. Landing mới không bắt buộc URL sản phẩm chưa tồn tại.
- `src/workos/server/actions/staff.ts`, `src/workos/actions/staff.ts`: action khởi tạo chỉ thêm gói thiếu, kiểm `services.manage`, dùng collection services hiện có. Không ghi khi chỉ mở trang; retry không reset giá/trạng thái. Không thêm registry module vì staff đã được đăng ký. Action sửa giá chặn phụ phí/tùy chọn ở gói trọn gói.
- `src/workos/server/collections/Quotes.ts`: server tạo snapshot tên/giá/vòng/đầu ra/SLA/cọc/thành phần/skill/quyền; bỏ dữ liệu giá từ client, chặn gói tắt, giữ snapshot khi cập nhật. Báo giá mới dùng 50% cọc độc lập cấu hình dịch vụ lẻ. Requote dùng điều khoản gói hiện hành và brief snapshot B3 cũ theo hành vi hiện hữu.
- `src/workos/server/collections/Orders.ts`: sao chép snapshot từ quote, đặt giá/vòng/SLA từ điều khoản đã chốt và giữ snapshot khi update. `includedRevisions` tiếp tục đi vào B4, không sửa engine review.
- `src/workos/server/actions/commerce.ts`: trả lỗi nghiệp vụ trước khi nhận báo giá của gói đã tắt; collection vẫn kiểm lại khi tạo đơn. Đơn đã tồn tại tiếp tục đi theo luồng thanh toán hiện hữu.
- `src/workos/server/actions/snapshot.ts`, `src/workos/legacy/store.tsx`: projection snapshot cho admin và khách; dòng giá gói dùng giá/tên đã chốt thay vì catalog sống.
- `src/workos/legacy/screens/client/Packages.tsx`, `src/workos/legacy/App.tsx`: route hash `#/app/goi-dich-vu`, menu, thẻ một cột mobile/ba cột desktop, bảng so sánh có cuộn ngang, chọn gói và mở brief.
- `src/workos/legacy/components/CreateBriefQuote.tsx`: nhận serviceCode để khóa lựa chọn gói, tái dùng form, xem lại, upload, nháp tùy chọn và gửi quote của B3.
- `src/workos/legacy/screens/client/Onboarding.tsx`: gợi ý gói theo ngành và mục tiêu 7 ngày.
- `src/workos/legacy/screens/client/QuoteDetail.tsx`, `OrderDetail.tsx`: hiển thị tên/đầu ra/thời gian/vòng/giá snapshot cho gói đã chốt.
- `src/workos/legacy/screens/admin/Services.tsx`: khởi tạo, danh sách, bật/tắt, sửa giá/vòng bằng action hiện có; cọc preview gói 50%, ẩn tùy chọn thêm, khóa phụ phí gấp.
- `src/workos/lib/sme-packages.test.ts`: ba unit test định nghĩa/form hợp lệ, gộp field, snapshot độc lập và gợi ý.
- `src/test/acceptance/cross-role.test.ts`: một kịch bản mới qua registry và local adapter thật (filesystem mock hiện hữu): phân quyền khởi tạo/sửa giá, khởi tạo lại, brief → quote → order đúng vòng, bỏ giá client giả mạo, sửa catalog không đổi quote/order, gói tắt không tạo quote/đơn mới.
- `docs/design/sme-packages.md`: mục tiêu, luồng, wireframe, trạng thái và accessibility trước khi xây UI.

## Quyết định và giới hạn

Không cần SQL/collection mới. Không sửa migration, engine, file sinh hoặc thêm secret. Không chạy tích hợp ngoài hay hứa doanh số.

Giá khởi tạo để admin xem và quyết định trước khi bấm khởi tạo: lịch tuần 1.490.000đ / 2 vòng / 4 ngày; bộ bán hàng 1.990.000đ / 2 vòng / 4 ngày; landing QC 3.900.000đ / 3 vòng / 7 ngày. Cọc 50%. Giá/vòng chỉnh được qua bảng giá; phần cọc, thành phần và skill khai báo trong code ở batch này. Skill/quyền là yêu cầu khai báo của gói, không tự cấp grant hay tạo tác vụ agent phụ. Gói là một đơn có nhiều đầu ra; Studio điều phối sản xuất và QC qua luồng hiện có.

Tính thêm-gói-thiếu dùng unique code hiện hữu; hai admin khởi tạo cùng lúc có thể một request nhận lỗi duplicate rồi retry. Không yêu cầu CAS hay SQL mới. Việc kiểm gói đang bật và tạo quote/order chưa phải một transaction khóa với action bật/tắt; cần kiểm thử race trước khi áp yêu cầu đồng thời chặt hơn. Không tuyên bố xử lý race này.

## Xác minh và việc còn lại

- Đã giải nén ZIP vào thư mục mới bằng Python vì không có unzip; HEAD xác nhận 8fa1ae4.
- Lệnh baseline bắt buộc `bun install && bun run test` dừng ngay: `bun: command not found` (127). Không có cài đặt xảy ra, không tạo node_modules.
- Các lệnh `bun run test`, `bunx tsc --noEmit`, `bun run build:node` không thực thi được do thiếu executable (127). **Chưa có kết quả test/typecheck/build pass.** Không tải/cài công cụ để khắc phục trong sandbox.
- Kiểm tra tĩnh Git và tính áp patch được ghi trong comment bàn giao. Test mới chưa chạy; không có smoke browser/local thực tế trong run này.
- Hark cần áp patch lên HEAD mục tiêu, chạy tsc, toàn bộ Vitest và build:node; rà diff và smoke local admin/khách tại 360px trước khi commit `feat/b8`.
- Smoke: admin khởi tạo → đổi giá/vòng → khách xem so sánh/chọn gói → nhập brief/xem lại/gửi → đổi giá admin → khách nhận quote tạo order giữ giá/vòng/đầu ra cũ → thanh toán/review B4. Kiểm khách B, bật/tắt trước gửi quote và trước nhận quote, lỗi mạng, nháp, keyboard và gói tháng vẫn hoạt động.
