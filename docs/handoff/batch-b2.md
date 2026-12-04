# B2 · Brand Kit theo khách

Bản patch trên HEAD `6f110bc`. Chưa nghiệm thu: chưa chạy install, test, typecheck, lint, build hoặc smoke trong run này. Hark cần áp patch và chạy đầy đủ cổng kiểm. Các số pass trong B1 là thông tin bàn giao, không phải kết quả của B2.

## Đã triển khai

- `src/workos/lib/brand-kit.ts`: schema Zod, giới hạn độ dài/số lượng, màu hex, URL HTTPS, digest tối đa 1.500 ký tự, projection đối tác che chuỗi email/SĐT.
- `server/collections/BrandKits.ts`: collection `brand-kits`, private upload `brand-media`, con trỏ `brand-defaults`. Đăng ký ở `lib/payload.ts`; tất cả dùng app_docs, không cần SQL.
- `server/collections/brand-service.server.ts`: scope khách/nhân sự, chặn partner và shop membership dùng quyền khách; kiểm tra chủ tệp; default hiệu lực; ký URL 5 phút.
- `server/actions/brand.ts`, `actions/brand.ts`, `server/registry.ts`: list/get/save/default/archive/digest/upload/sign qua RPC. Upload PNG/JPEG/WebP tối đa 2 MB, tên tệp lưu bằng UUID, không đưa tên file có thể chứa liên hệ vào URL.
- `server/collections/Quotes.ts`, `Orders.ts`, `server/actions/commerce.ts`: báo giá nhận kit active mặc định hoặc kit được chọn hợp lệ; order chốt brandKit/brandDigest/brandSnapshot khi chuyển từ quote; hook giữ nguyên snapshot khi update.
- `server/collections/brand-execution.server.ts`, `server/actions/modules.ts`, `workforce.ts`: thêm đoạn Thương hiệu trước brief; đơn đọc snapshot thay vì kit hiện tại; Lan/QC được yêu cầu checklist màu/logo/từ cấm, lưu phản hồi thật vào events nội bộ sau khi chạy thành công.
- `lib/modules.ts`, `server/actions/modules.ts`, `screens/ModulePartners.tsx`, `screens/admin/Jobs.tsx`: việc đối tác gắn orderCode đã kiểm quyền, chỉ người được giao nhận projection và link logo ký từ snapshot. Việc mở chưa giao không nhận kit.
- `legacy/screens/client/BrandKits.tsx`: danh sách/trình sửa tên, trạng thái, logo/biến thể/nền tối, màu có preview, font, giọng văn, từ/câu mẫu, quy tắc, tham khảo ảnh/link, ngành/thị trường; loading/error/empty/saving và chế độ chỉ xem.
- `legacy/App.tsx`, `screens/client/Account.tsx`, `Onboarding.tsx`: hash route/menu thương hiệu, liên kết tài khoản, chuyển sang tải logo/màu sau khi lưu onboarding.
- `screens/admin/Customers.tsx`: tab Thương hiệu dùng chung editor; `Jobs.tsx`, `legacy/store.tsx`, `server/actions/snapshot.ts`: xem nhanh digest đã chốt trên đơn.
- `docs/design/brand-kits.md`: luồng, wireframe chữ, trạng thái và lưu ý accessibility trước khi xây màn hình.

## Quyết định

- `isDefault` trong API là giá trị tính từ một con trỏ có ID bằng customer trong `brand-defaults`. Không lần lượt bật/tắt nhiều document. Lựa chọn đồng thời dùng last-writer-wins trên cùng con trỏ; chỉ một kit active được trả về là mặc định. Nếu con trỏ không còn hợp lệ, chọn kit active đầu tiên theo createdAt,id. Nếu chỉ có draft thì chưa có kit dùng cho báo giá. Boolean lưu trong document kit luôn false; mọi UI phải dùng action chuyên dụng.
- Digest lưu trên order không chứa URL hết hạn. Snapshot giữ nội dung và media IDs; runtime ký lại logo từ snapshot, không đọc nội dung kit hiện tại. `brandKitDigest` trả tối đa một link logo để giữ giới hạn 1.500 ký tự; trường hợp URL dài hơn 900 ký tự thì bỏ link thay vì cắt hỏng chữ ký. Các logo đầy đủ có thể xem bằng action cấp URL hoặc qua projection đối tác.
- Kit bị lưu trữ không thể được chọn cho quote/order mới; đơn đã tạo vẫn giữ snapshot. Quote đang chờ nhưng kit đã bị lưu trữ/ngừng active cần tạo lại báo giá với kit hợp lệ.
- Lan lưu câu trả lời QC thật; đây không phải kiểm định hình ảnh tự động. Prompt yêu cầu ghi CHƯA KIỂM CHỨNG nếu chưa xem được logo/màu. Event có internal=true nên không lộ bản nháp QC qua snapshot khách.
- Không sửa engine, SQL, migration, file sinh tự động hoặc secret. Chưa tạo commit vì chưa có kết quả cổng kiểm.

## Test đã viết, CHƯA CHẠY

- `src/workos/lib/brand-kit.test.ts`: hex, giới hạn, URL, digest ổn định/giới hạn/link nguyên vẹn, projection không chứa liên hệ.
- `src/workos/server/actions/brand.test.ts`: scope A/B, chặn membership đối tác, quyền nhân sự, chọn mặc định đồng thời, archive fallback, validation và tệp khác chủ, save/readback, URL, upload sai định dạng, trusted hook/updatedBy.
- `src/workos/server/actions/brand-flow.test.ts`: quote → order → Lan dùng snapshot cũ khi kit đổi; khóa snapshot qua hook; chặn kit khác khách; quote nhân sự/requote; workforce input; projection chỉ sau khi giao đối tác; tương thích input cũ.
- Các test dùng mock theo mẫu repo. Chưa chứng minh persistence filesystem/reload trình duyệt hoặc giao dịch thật bằng mock.

## Hark cần làm / giới hạn còn lại

1. Chạy git apply --check trên HEAD mục tiêu, tsc, toàn bộ Vitest, build:node và smoke local. Sửa lỗi nếu cổng kiểm phát hiện; chưa coi B2 hoàn tất trước khi tất cả qua.
2. Smoke admin + khách: tạo kit active + logo → đặt mặc định → quote → order → sửa kit → chạy agent/Lan → reload, kiểm tra snapshot và sự kiện; đối tác chỉ nhận kit sau khi được giao. Chạy AI thật cần cấu hình provider của chủ dự án.
3. AI đề xuất kit từ website/mô tả là tùy chọn và chưa triển khai; không gọi website, không mô phỏng AI.
4. Chọn kit cụ thể có qua API persistQuote/persistStaffQuote; UI báo giá hiện dùng kit mặc định (đổi mặc định ở trang Thương hiệu trước khi tạo quote).
5. Sự kiện QC nối vào mảng events theo cơ chế hiện hữu, chưa có CAS chống mất event khi nhiều tác vụ ghi đồng thời. Không bổ sung SQL trong batch này.
6. Link ký hết hạn sau 5 phút; tải lại dữ liệu để lấy link mới. Giới hạn 1.500 ký tự có thể cắt bớt hướng dẫn dài; bộ kit gốc và snapshot vẫn đầy đủ. Projection che liên hệ trong văn bản, không OCR ảnh logo khách tải lên.
