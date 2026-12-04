# B3 · Form brief theo dịch vụ

Bản patch dựa trên HEAD `73cb53d`. **Chưa nghiệm thu**; không có kết quả test/typecheck/build/smoke thành công trong run này. Không tạo commit khi chưa qua cổng kiểm.

## Đã triển khai / file và lý do

- `lib/brief-form.ts`: schema form, key duy nhất, điều kiện có đích hợp lệ/không vòng lặp, giới hạn lựa chọn, required chỉ cho field đang hiện, kiểm tra kiểu/range, bỏ câu trả lời ẩn/không khai báo, xuất text theo thứ tự form.
- `lib/brief-templates.ts`, `lib/services.ts`, `legacy/lib/catalog.ts`: mẫu catalog cho logo/Thiết kế, Social, Video, Landing và QC; Video có câu hỏi tư liệu chỉ hiện khi khách có nguồn riêng. Catalog fallback phục vụ document cũ, không ghi lại hàng loạt dữ liệu seed. Xử lý group rỗng do payload-lite tự khởi tạo.
- `server/collections/Services.ts`: group briefForm và kiểm tra schema/phiên bản tăng trong hook; `server/actions/brief.ts`, `actions/brief.ts`, `server/registry.ts`: saveServiceBriefForm có services.manage, upload private và cấp URL tư liệu theo quyền trên đơn.
- `server/collections/BriefMedia.ts`, `lib/payload.ts`: collection upload private mới, dữ liệu trong app_docs; PNG/JPEG/WebP/MP4/PDF tối đa 10 MB. Tên lưu UUID, URL ký 5 phút. Không sửa engine/SQL/migration.
- `server/collections/brief-service.server.ts`: kiểm tra lại answers/version ở server, quyền sở hữu tệp và MIME, Brand Kit qua quy tắc B2; tạo text legacy và input agent có answers cấu trúc cùng URL tư liệu có hạn.
- `server/collections/Quotes.ts`, `Orders.ts`: briefAnswers, briefFormVersion và briefFormSnapshot để nhãn/lựa chọn/điều kiện lịch sử không đổi khi Studio sửa form; khóa dữ liệu cấu trúc khi update, copy từ quote sang order.
- `server/actions/commerce.ts`: nhận dữ liệu brief mới; requote từ quote hết hạn được đọc và kiểm chủ lại trong hook, giữ brief lịch sử kể cả quote text cũ. Tạo quote mới bình thường phải đáp ứng form hiện tại.
- `server/actions/modules.ts`: gắn brief cấu trúc và link tư liệu vào runAgent cho order đã kiểm quyền; giữ hướng dẫn thương hiệu B2. Chưa gọi AI thật.
- `server/actions/snapshot.ts`, `legacy/store.tsx`: đồng bộ form/câu trả lời/snapshot/goal7Days tới UI. Chat hướng khách sang Báo giá để điền form khi dịch vụ có form, tránh tạo quote text không hợp lệ. Luồng nhân viên đợi server lưu rồi mới hydrate.
- `legacy/components/BriefFields.tsx`: renderer dùng chung, upload private, chọn kit, lỗi từng field và trình đọc cấu trúc có fallback text cũ.
- `legacy/components/CreateBriefQuote.tsx`, `legacy/screens/client/Quotes.tsx`: tạo yêu cầu theo dịch vụ, xem lại trước khi gửi, nháp cục bộ bật theo lựa chọn khách, phân vùng user/service/version, xóa nháp sau khi gửi; dùng mã yêu cầu ổn định trong phiên form để retry không tạo thêm quote.
- `legacy/components/BriefFormBuilder.tsx`, `legacy/screens/admin/Services.tsx`: thêm/xóa/sắp xếp field, options, min/max, MIME, điều kiện, preview cùng renderer khách, lưu phiên bản mới.
- `legacy/screens/admin/Inbox.tsx`: nhân viên cũng điền form theo dịch vụ khi gửi quote, nhận lỗi thay vì hiển thị quote chưa lưu.
- `legacy/screens/admin/Jobs.tsx`, `legacy/screens/client/OrderDetail.tsx`: đọc câu trả lời theo form snapshot, mở tư liệu sau khi server kiểm quyền; giữ text fallback.
- `server/collections/Users.ts`, `server/actions/appAuth.ts`, `legacy/screens/client/Onboarding.tsx`: phần B1 giao bổ sung — lưu mục tiêu “Bạn muốn có gì trong 7 ngày tới?”, gợi ý dịch vụ theo ngành. Mục tiêu gợi điền cho form brief mới.
- `docs/design/brief-forms.md`: luồng, wireframe chữ, trạng thái và accessibility trước khi thêm UI.
- Test mới: `lib/brief-form.test.ts` (6), `server/actions/brief.test.ts` (8), `legacy/components/BriefFields.test.tsx` (2). `server/actions/brand-flow.test.ts` cập nhật fixture với câu trả lời bắt buộc để tiếp tục kiểm B2.

Các đường dẫn trên tương đối với `src/workos/`, trừ `docs/`.

## Trạng thái kiểm chứng

- Đã đọc AGENTS.md, AI_HANDOFF.md, roadmap.md và docs/handoff/*.md.
- Sandbox không có Bun. Các lệnh baseline/kiểm cuối dừng ở `bun: command not found` (exit 127), trước khi chạy package manager, Vitest hoặc build. Không có package/tool nào được cài, không tạo node_modules.
- Typecheck chưa chạy. Không có kết quả pass để báo. Không chạy lint, không smoke trình duyệt/local DB, không chạy AI thật.
- Đã rà diff và chạy `git diff --check`: không có lỗi whitespace.
- Patch gồm file mới nhờ `git add -N`; cập nhật nhiều lần từ thay đổi đầu tiên.

## Quyết định / giới hạn và việc Hark còn phải làm

1. Áp patch lên HEAD mục tiêu, chạy tsc, toàn bộ Vitest, build:node và smoke đầy đủ trước khi commit. Kiểm thử mock không chứng minh persistence/storage/network thực tế.
2. Smoke admin + khách: onboarding lưu goal → kit B2 active → tạo Video → đổi nguồn Studio/tư liệu riêng và quan sát required → upload MP4/ảnh → bật nháp/reload → xem lại/gửi → chấp nhận quote → xem tư liệu trong đơn → chạy agent thật với brand + brief cấu trúc; đổi form/kit sau đó và kiểm đơn cũ giữ snapshot. Kiểm khách khác không đọc được file.
3. Kiểm thêm luồng Inbox của nhân viên, chat chuyển sang trang Báo giá, quote text cũ/quote hết hạn tạo lại, mobile và lỗi upload/network. Chưa có browser smoke trong run này.
4. Nháp chỉ lưu khi khách bật; chứa answers/ID tư liệu và tên thương hiệu, không lưu binary hoặc signed URL. Xóa khi gửi thành công/tắt tùy chọn. File đã tải nhưng bỏ form chưa có tác vụ thu gom; không tự xóa tư liệu có thể còn được đơn lịch sử dùng.
5. Form dùng version tăng và last-writer-wins hiện hữu; chưa có CAS chống hai admin lưu cùng lúc. Không đề xuất/thêm SQL cho batch này.
6. Upload tái sử dụng cơ chế storage/signed URL của payload-lite qua collection riêng. MIME là loại khai báo từ upload; chưa có quét virus/phân tích nội dung file. Studio nên dùng accept trong phạm vi các MIME được action hỗ trợ. Cần smoke giới hạn body của môi trường triển khai với video 10 MB.
7. URL tư liệu agent hết hạn sau 5 phút, được ký lại mỗi lần chạy. Không khẳng định model/runtime nào đã tải hoặc hiểu tệp. Chạy tích hợp thật dùng cấu hình provider của chủ dự án; không có secret mới.
8. Chọn Brand Kit trong form là field tùy chọn của mẫu; nếu bỏ trống, quote vẫn áp quy tắc kit mặc định B2. Không sửa đơn cũ theo kit/form hiện tại.
