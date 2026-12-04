# B5 · Bình luận video theo thời gian

HEAD đầu vào: `f2248f0`. Patch: `batch-b5.patch`. Đã viết mã và test; **chưa nghiệm thu**, chưa tạo commit.

## Thay đổi và file

Các đường dẫn dưới đây tương đối với `src/workos/`, trừ `docs/`.

- `server/collections/ReviewComments.ts`: mở rộng kind=timecode; thêm timeSec/endSec/assetId, giữ nguyên các trường này cùng round khi khách trả lời/xác nhận. Hook kiểm tra comment video khi tạo/cập nhật, dùng dữ liệu đã hợp nhất cho update từng phần của nhân sự.
- `server/collections/review-timecode.ts`: policy kiểm số hữu hạn, không âm, endSec >= timeSec, tệp MP4 preview đúng đơn/phiên bản, giới hạn theo durationSec khi có. Không đặt luật trong payload-lite.
- `server/actions/review.ts`: kiểm mọi timecode trước khi ghi capture/comment; gắn round khách hiện tại theo B4; khóa trùng gồm round/kind/assetId/timeSec/endSec để cùng nội dung ở hai giây/tệp khác nhau vẫn được lưu. Giữ quyền tạo của luồng khách hiện hữu.
- `lib/order-delivery.ts`, `server/actions/delivery.ts`: nhận durationSec tùy chọn qua schema, lưu cho MP4 và trả metadata trong danh sách tệp đã kiểm quyền. Không thêm action/RPC mới.
- `legacy/lib/video-metadata.ts`, `legacy/components/OrderDelivery.tsx`: đọc metadata MP4 trước upload, thu hồi object URL và dọn timer; timeout/lỗi đọc metadata vẫn cho upload không có thời lượng.
- `lib/review-timecode.ts`: sort ổn định theo thời gian (comment cũ đứng sau), nhãn phút:giây.
- `server/actions/snapshot.ts`, `legacy/store.tsx`: giữ kind/timeSec/endSec/assetId khi hydrate, sắp theo thời gian ở snapshot khách và Studio. Không nuốt timecode tọa độ 0,0 thành ghi chú chung.
- `legacy/components/VideoProof.tsx`: phát video qua signed URL hiện có, ghim tọa độ trên khung đang dừng, thanh tua và chấm comment, chọn comment để tua/dừng, Space phát/dừng, mũi tên tua 1 giây, tải lại URL khi lỗi. Có trình đọc comment đã gửi trong Revise sau khi vòng khách kết thúc.
- `legacy/screens/client/Revise.tsx`: chọn video thật phiên bản hiện tại, nhập comment/range tùy chọn, danh sách theo thời gian, click comment tua kể cả click lại cùng comment; giữ nháp và submit B4. Tắt capture/khoanh vùng khi chọn video.
- `docs/design/video-proofing.md`: luồng, wireframe, trạng thái, copy và accessibility trước khi xây UI.

## Test đã viết, chưa chạy

- `server/collections/review-timecode.test.ts`: biên thời gian/range, duration không có, tệp sai đơn/phiên bản/loại, sort, khóa metadata khi reply và quyền collection.
- `server/actions/review-timecode.test.ts`: tạo rồi đọc qua snapshot scoped, round hiện tại, phân biệt giây/tệp/range và retry, validate trước mọi ghi, quyền/phiên bản/vòng khách.
- `legacy/components/VideoProof.test.tsx`: ghim khi dừng, tọa độ, Space, mũi tên/chặn biên, chấm timeline và tua lại cùng comment.
- `lib/order-delivery-timecode.test.ts`: schema duration tùy chọn, hữu hạn và không âm.

## Kiểm chứng thực tế

- Đã đọc quy ước repo và tài liệu bàn giao. HEAD đúng f2248f0.
- Không có Bun trong sandbox. Lệnh baseline `bun install && bun run test` dừng ngay ở `bun: command not found` (127), trước khi cài bất kỳ gói nào. Các lệnh kiểm cuối `bun run test` và `bun run build:node` cũng dừng ở lỗi thiếu executable (127); không có test/build thực sự chạy. Không cài công cụ/gói, không tạo node_modules.
- Không chạy typecheck, lint hoặc smoke local/browser. Không có kết quả pass để báo.
- `git diff --check` sạch. `git apply --cached --check` với index tạm đọc từ HEAD f2248f0 thành công. Hark cần chạy apply-check, tsc, toàn bộ Vitest, build:node, đọc diff và smoke trước khi commit.
- Không sửa engine, SQL/migration, file sinh tự động hay secret; không cần SQL mới.

## Quyết định, giới hạn và phần Hark còn phải làm

1. `assetId` là ID tệp upload thật, tách khỏi `asset`/`assetKey` dạng index cũ để không phá ghim ảnh. Preview video dùng quyền cấp signed URL hiện có; browser không truy vấn bảng.
2. durationSec là metadata do trình duyệt người có work.manage cung cấp khi tải MP4; server kiểm schema và dùng giá trị đã lưu, không chạy ffprobe/phân tích container. Tệp cũ hoặc trình duyệt không đọc được metadata chỉ kiểm thời gian không âm/range hợp lệ; không backfill và không coi metadata là chứng thực nội dung.
3. Gửi batch comment rồi quyết định vòng duyệt vẫn là hai bước của luồng B4, chưa có transaction SQL chung. Khi quyết định lỗi, comment có thể đã lưu; retry dùng khóa trùng mới. Không khẳng định chống mọi race gửi đồng thời và không thêm SQL ngoài phạm vi.
4. Chỉ ghim MP4 preview, không ghim video gốc hoặc video ngoài hệ thống. Range là input giây kết thúc tùy chọn; ghim hiển thị trong range, hoặc 0,5 giây sau mốc với comment đơn.
5. Smoke khách + admin: upload MP4 có metadata → QC → mở vòng khách → ghim giây 0/giữa/cuối → cùng nội dung ở hai giây → range → Space/mũi tên/timeline → đổi video → lưu nháp/reload → gửi → mở lại màn sửa để đọc/tua comment đã gửi; kiểm dữ liệu snapshot Studio. Thử khách khác/tệp khác đơn, URL hết hạn, phiên bản cũ, lỗi gửi quyết định/retry, mobile và keyboard.
6. Mock test không chứng minh persistence hoặc phát MP4 thật. Hark phải áp patch và chạy đủ sáu bước nghiệm thu của issue. Không có câu hỏi credential hoặc yêu cầu SQL đang chờ.
