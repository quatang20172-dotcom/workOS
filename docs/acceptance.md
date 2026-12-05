# B7 · Nghiệm thu xuyên vai trò

Trạng thái: đã viết test, **chưa chạy hoặc nghiệm thu**. HEAD đầu vào: `be96b6a`.

## Phạm vi tự động

File: `src/test/acceptance/cross-role.test.ts` (6 test), helper `seed.ts`.

Các action được lấy từ registry thật; không mock action, auth, payload hoặc planner giao dịch.
Chỉ mock `node:fs`, bao gồm cả named exports và `default`, theo mẫu
`local-review-transactions.test.ts`. Mỗi test reset module/cache, dùng local mode và
`.data/workos-db.json` trong thư mục test tạm ảo, không đọc/ghi DB local của người chạy.
Upload chỉ dùng byte fixture, không phải ảnh/video có thể trình chiếu.

Helper tái sử dụng seed catalog mặc định của local backend; tài khoản Studio, khách và partner,
cùng số credit 5.000.000, lấy theo `scripts/seed-accounts.ts`. Tài khoản B và staff hạn quyền
dùng miền `example.test`. Backend chỉ được ghi trực tiếp khi dựng fixture vai trò, membership,
profile partner và credit. Mọi bước nghiệp vụ đều gọi action từ registry.

| Tiêu chí | Kiểm tra |
| --- | --- |
| Đăng ký, đăng nhập seed | Đăng ký profile qua registry, kiểm đăng nhập khách và manager bằng mật khẩu local thật |
| Brand Kit → brief → quote → order | Khách tạo kit active; admin lưu form logo phiên bản 2; khách gửi brief, kiểm giá seed và snapshot kit/brief trên đơn |
| Intent cọc và thanh toán nội bộ | Accept quote hai lần giữ cùng đơn/intent; trả cọc bằng credit seed, không gọi cổng thanh toán |
| Staff nhận, nộp bản nháp và QC | Phân công reviewer manager, upload ảnh + MP4, submit; khách chưa thấy preview/Inbox trước QC; thiếu quyền hoặc khách không duyệt QC được |
| Inbox khách | Sau QC có đúng một mục review của đơn; sau yêu cầu sửa mục đó biến mất |
| Ghim ảnh và video | Capture ảnh, pin, timecode 3–5 giây gắn đúng round/asset; gửi lại không nhân đôi comment/lượt sửa |
| Vòng mới và sửa nhỏ | Nộp v2, QC, khách approved_with_changes; Studio chấp thuận; retry không thêm event/intent; không trừ thêm lượt |
| Duyệt thường hai lần | approveManagedDraft trả cùng paymentId, giữ nguyên DB và số lượt sửa |
| Bàn giao | Upload original; URL và danh sách tải chặn trước trả đủ; credit final đưa đơn completed và mở original |
| Phân quyền khách B | Không đọc kit, vòng duyệt, assets của A; snapshot B không chứa đơn/quote/payment của A; Inbox B rỗng |
| Partner | Offer mở chưa có brand; sau bid/assign mới nhận projection hướng dẫn thương hiệu; API đọc kit trực tiếp vẫn bị chặn |
| Stale expected | Đổi hạn sau khi lấy expected; RPC atomic từ chối expected cũ, không đổi disk/số rename; action từ chối mở vòng sai version |
| Rename lỗi | Quyết định sửa nhỏ bị từ chối; disk, toàn bộ cache docs, comment, intent giữ nguyên; retry thành công chỉ publish một lần |

Kiểm tra stale expected gọi bổ sung RPC backend thật để truyền snapshot cũ: action không cho
client gửi expected tùy ý. Các bước dựng và đổi hạn vòng vẫn qua registry.

## Lệnh Hark chạy trong môi trường có dependencies

```sh
git apply --check batch-b7.patch
git apply batch-b7.patch
bun run test src/test/acceptance/cross-role.test.ts
bunx tsc --noEmit
bun run test
bun run build:node
```

Sau đó rà diff, smoke local theo checklist bên dưới; chỉ commit khi đủ gate.
Test filesystem mock không chứng minh độ bền filesystem thật, nhiều process, PostgreSQL hoặc giao diện.

## Smoke tay bắt buộc

- Local DB riêng: seed tài khoản, đăng nhập khách/manager; đi lại luồng quote → cọc → nháp → QC
  → Inbox “Cần bạn xử lý” → ghim → sửa → v2 → sửa nhỏ → Studio chấp thuận → trả đủ → original.
- Viewport 360px: form brief, Inbox, pin ảnh, video/timecode, nút quyết định, trạng thái loading/error,
  so sánh phiên bản và tải original không tràn ngang; kiểm bàn phím/focus.
- Ảnh/MP4 hợp lệ: phát/tua theo comment, capture đúng vị trí, đổi phiên bản; fixture byte trong Vitest
  không kiểm codec, duration trình duyệt hoặc render ảnh.
- Signed URL thật: URL hết hạn được cấp lại, người khác không xin được URL; trước trả đủ bị chặn,
  sau trả đủ tải đúng original và tên file. Không xem URL local mock là bằng chứng Storage hoạt động.
- Supabase thử nghiệm riêng với schema đã được duyệt: thực hiện lại quyền, QC gate, hai request
  quyết định cùng/khác nhau, stale expected và rollback comment/intent; xác minh quyền RPC service role.
  Không dùng dữ liệu tiền/PII thật, không thêm SQL trong B7.
- B7 chỉ kiểm thanh toán nội bộ bằng credit seed; payOS/SePay và webhook thật nằm ngoài bằng chứng này.

## B23 · IA, mobile và trợ năng (chờ Hark nghiệm thu)

Test mới: `src/test/acceptance/ia-nav.test.ts`, `src/workos/legacy/dialog-focus.test.tsx`.
Render router/screen thật với snapshot rỗng và RPC fixture; duyệt menu/tab của admin,
manager, specialist, finance, khách và menu portal đối tác; kiểm một h1, alias, chặn tab
ngoài quyền. Không thay thế nghiệm thu dữ liệu seed thật, persistence hoặc tích hợp.

Hark chạy apply-check, tsc, toàn bộ test, build:node và smoke local trước khi commit.
Agent chưa chạy các cổng này. Sau deploy, Hark dùng Playwright viewport trên Render
hoặc Long dùng điện thoại thật; ghi URL, ngày, vai trò, kết quả và ảnh lỗi.

Kiểm **cả 360px và 390px** cho từng dòng sau:

| Màn chính | Kiểm tay |
| --- | --- |
| Tổng quan Studio | KPI xuống dòng, badge số và bottom tab đúng vai trò |
| Cần xử lý | Tab hub có aria-current, lọc và mục chờ không tràn |
| Sản xuất | Bảng/card, nút và chi tiết không bị bottom bar che |
| Khách hàng | Bảng cuộn trong khung, liên kết hồ sơ dễ chạm |
| Tài chính | Bảng giao dịch cuộn ngang, số tiền và bộ lọc đọc được |
| Studio AI | Thẻ và modal cấu hình cuộn được, Esc và trả focus |
| Tổng quan khách | CTA, trạng thái có chữ và badge đúng số |
| Đặt việc | Chọn dịch vụ, form brief, lỗi và nút gửi đủ 44px |
| Đơn hàng khách | Tab, chi tiết, duyệt nháp và sổ credit không tràn |
| Cổng đối tác | Bốn mục portal, ứng tuyển, hồ sơ và thu nhập dễ chạm |

- [ ] Lặp cả bốn vai trò Studio, khách và đối tác bằng tài khoản seed/local thật.
- [ ] “Thêm” có nhóm như sidebar; badge cùng giá trị với sidebar và bottom tab.
- [ ] Modal/brief/Thêm: Tab và Shift+Tab không thoát, Esc đóng, focus về nút mở;
  thử modal lồng, nội dung dài, bàn phím ảo và đổi hướng màn hình.
- [ ] Mỗi trang đúng một h1; tab hub được trình đọc màn hình báo là trang hiện tại.
- [ ] Control chạm tối thiểu 44×44px; trạng thái vẫn hiểu khi bỏ màu.
- [ ] Bảng rộng cuộn trong khung ở 360/390px; trang không có cuộn ngang toàn thân.
- [ ] Kiểm loading/error/empty và dữ liệu dài; xác nhận trên Render sau deploy.
