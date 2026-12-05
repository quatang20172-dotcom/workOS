# B17 · Chi tiết đơn và báo giá khách hàng — chờ Hark nghiệm thu

Đầu vào: zip `workos-b66f773.zip`, master `b66f773`. Patch đầy đủ từ HEAD này; đã hợp nhất phần B17 cũ từ `5c159a0` bằng tay ở các hunk không khớp. Chưa tạo commit.

## Thay đổi và file

Các đường dẫn bên dưới tương đối với `src/workos/legacy/`.

- `App.tsx`, `nav.ts`: bỏ màn `/sua` riêng; `/sua` và `/ban-nhap` là alias `/duyet`, giữ mã đơn. Hash router hiện có canonical hóa URL nên reload giữ tab.
- `screens/client/OrderDetail.tsx`: dùng `DetailLayout` của B14 trong `ui.tsx`, bốn tab Tiến độ / Duyệt / Tệp / Thanh toán; chấm Cần bạn duyệt khi `job=client_review`; nhúng nội dung Revise thay cho khu Bản nháp cũ. Giữ tìm đơn bằng snapshot `useMine` và các RPC hiện có.
- `screens/client/Revise.tsx`: hỗ trợ nhúng; vòng khách vẫn có ReviewRoundPanel, ghim/khoanh vùng, VideoProof timecode, AiFeedbackPanel và gửi sửa. Ngoài vòng khách hiển thị lịch sử, so sánh phiên bản, video đã góp ý và trao đổi chỉ đọc. Sau gửi sửa quay về `/duyet`.
- `components/ReviewRoundPanel.tsx`: prop `readOnly` chặn các điều khiển thay đổi vòng duyệt. `ReviewThreads` trên HEAD mới đã có prop tương đương nên không sửa.
- `components/LifecycleStepper.tsx`: chỉ bổ sung mapping nghiệp vụ và câu ai cần làm tiếp; render bằng **Stepper B14 trong ui.tsx**, không tạo Stepper hoặc DetailLayout thứ hai. Sáu bước Báo giá → Cọc → Sản xuất → Duyệt → Thanh toán cuối → Bàn giao; đơn hủy không đánh dấu bước hiện tại.
- `screens/client/QuoteDetail.tsx`: DetailLayout B14 + vòng đời; giải thích chấp nhận tạo đơn và chuyển thanh toán cọc, giữ credit/kết hợp/VietQR hiện có; bỏ khẳng định payOS đã kết nối. Danh sách báo giá vẫn nằm trong tab Đơn hàng có sẵn từ B11.
- `screens/client/Orders.tsx`: tìm theo mã đơn chỉ hiện khi tổng đơn của khách > 10; khi nhỏ hơn không áp bộ lọc tìm kiếm cũ đang ẩn.
- `screens/client/Quotes.tsx`: empty state có CTA Đặt việc.
- `screens/client/Payment.tsx`: nói rõ khi chưa có cổng tự động Studio đối soát thủ công, bỏ khẳng định webhook luôn hoạt động; dùng nhãn biên nhận và nhắc không phải hóa đơn thuế; quay lại tab Duyệt khi mua lượt sửa.
- `components/QuoteLines.tsx`: chữ thường theo UI chung, số tiền monospace/tabular; tên dài xuống dòng, key không trùng khi nhãn trùng, copy Tổng cộng/Giảm giá; phân biệt thiếu hoặc sai dữ liệu giá với danh sách hạng mục rỗng, không bịa tổng tiền.

## Test đã viết, chưa chạy

- `nav.test.ts`: alias `/sua`, `/ban-nhap` → `/duyet`, canonical `/duyet` giữ nguyên.
- `components/LifecycleStepper.test.tsx`: awaiting_deposit, running, client_review, awaiting_final, completed, canceled; nội dung người xử lý tiếp; bước báo giá.
- `screens/client/OrderDetail.test.tsx`: từ alias mở tab Duyệt và VideoProof thật (mock RPC), ghim giây 3/tọa độ rồi gửi batch; lịch sử chỉ đọc/remount; không render đơn không có trong snapshot khách.
- `screens/client/Orders.test.tsx`: biên 10/11 đơn cho tìm kiếm.
- `components/QuoteLines.test.tsx`: số lượng/tổng/cọc, giá thiếu/rỗng, NaN/cọc vượt tổng.
- Giữ nguyên `components/VideoProof.test.tsx` (pin, keyboard, timeline); các test phân quyền server hiện có, gồm `src/workos/server/actions/reviewRounds.test.ts`, không thay đổi.

## Kiểm chứng và giới hạn

- Giải nén không tương tác vào thư mục mới bằng `python3 -m zipfile` vì sandbox không có unzip. HEAD xác nhận `b66f773`.
- Đã đọc hướng dẫn repo, roadmap và tài liệu handoff. Không cài gói/tool, không tạo node_modules. Không chạy baseline, Vitest, tsc, lint, build hoặc smoke theo giới hạn sandbox của batch. Không có kết quả pass để báo.
- `git diff --check` sạch; `git apply --cached --check` thành công trên index tạm đọc từ HEAD b66f773. Chỉ kiểm tra tĩnh mã nguồn và Git. Mock UI không chứng minh persistence, phát media thật hoặc quyền server thực tế.
- Không sửa server, store, ui.tsx, SQL/migration, file sinh hoặc thêm secret. Không cần SQL/credential mới; không kết nối hay giả lập cổng thanh toán.
- Giữ luồng ghim ảnh/khoanh vùng/Artwork và draft localStorage có sẵn của Revise; chưa xác minh ghim ảnh upload thật qua browser. Không thay đổi cách lưu ghim ảnh của batch trước.

## Hark còn phải làm

1. Áp patch lên b66f773, chạy tsc, toàn bộ Vitest (gồm test mới), build:node, rà diff; chỉ commit sau khi đủ gate.
2. Smoke seed client_review có ảnh/video: mở alias /sua, reload giữ /duyet; phát/dừng/ghim timecode và ảnh, gửi sửa, đọc lịch sử sau sync; duyệt/chấp nhận rồi thanh toán cuối/tải tệp. Kiểm phiên bản cũ và hai tài khoản khách A/B.
3. Kiểm mobile, lỗi RPC/media hết hạn, credit/kết hợp, báo giá hết hạn/từ chối, danh sách 10/11 đơn, empty/error QuoteLines. Xác nhận câu đối soát thủ công phù hợp cấu hình cổng thật; frontend hiện không có cờ chứng minh webhook đã cấu hình nên copy có điều kiện, không suy từ tên gateway.
