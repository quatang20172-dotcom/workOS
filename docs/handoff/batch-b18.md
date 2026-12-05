# B18 · Dịch vụ & gói — chờ Hark chạy gate

Đầu vào: `workos-b66f773.zip`, HEAD `master b66f773`. Không tạo commit khi chưa qua gate.

## Đã thay đổi

- `src/workos/legacy/screens/admin/Services.tsx`: bảng dịch vụ gọn, không dựng editor từng dòng; tách danh sách gói theo `smePackage`, hiển thị thành phần/cọc/vòng/trạng thái, khởi tạo gói qua action có sẵn khi rỗng hoặc còn thiếu.
- `src/workos/legacy/screens/admin/ServiceDetail.tsx`: trang chi tiết hash với tab `gia`, `brief`, `xem-truoc`; chỉnh giá/phụ phí/vòng/add-on/trạng thái qua `updateManagedService`, giữ nháp khi lỗi, chặn gửi trùng, StickySaveBar ẩn khi không đổi. Preview dùng BriefFields/QuoteLines, báo giá mẫu gồm mọi add-on.
- `src/workos/legacy/App.tsx`: sửa một nhánh render để truyền tab gói, mã dịch vụ và tab chi tiết. Không thêm TanStack routes hay sửa nav.
- `src/workos/legacy/components/BriefFormBuilder.tsx`: key máy dưới disclosure “Nâng cao”, StickySaveBar dựa trên thay đổi và validation; lưu phiên bản mới bằng action brief hiện hữu, chặn gửi trùng.
- `src/workos/legacy/screens/admin/ResourceProducts.tsx`: ListToolbar tìm theo tên, một nút thêm trên toolbar; empty state dùng hint.
- `Services.test.tsx`, `ResourceProducts.test.tsx`, `components/BriefFormBuilder.test.tsx`: test mới theo mẫu Vitest/testing-library hiện hữu: giới hạn <200 phần tử/1 button khi có 4 dịch vụ, save bar ẩn khi sạch, lưu giá đúng một lần, giá lỗi, giữ nháp khi lỗi action, gói tắt “Tạm ẩn”, chỉnh vòng gói qua action, khởi tạo khi click, preview, sửa câu hỏi/key nâng cao, kho chỉ một nút thêm.
- `docs/design/service-admin.md`: luồng, wireframe, trạng thái và accessibility trước khi sửa UI.

## Quyết định và giới hạn

- Chỉ tổ chức lại UI; giữ nguyên action, schema, collection, giá tối thiểu 100.000đ và quyền phía server. Không cần SQL; không tạo proposal SQL. Không chạm engine, store, migration, file sinh hoặc secret.
- Cọc dịch vụ lẻ chỉ đọc theo cài đặt chung và ngưỡng đơn nhỏ; cọc SME cố định 50% theo hợp đồng hiện có. Không thêm field cọc riêng vì action không hỗ trợ.
- Trạng thái gói được chỉnh trong trang chi tiết bằng công tắc Đang bán rồi Lưu thay đổi. Giá/số vòng cũng được sửa ở đây.
- Giá và brief lưu độc lập qua hai action sẵn có, không tuyên bố giao dịch nguyên tử. Tab Xem trước hiển thị brief đã lưu; preview trong Form brief hỗ trợ xem câu hỏi nháp. Chuyển tab chi tiết giữ editor đang mount để giữ nháp; rời trang chưa có chặn điều hướng khi có nháp.
- Không sửa bộ lọc phía khách; B8 cần được chạy lại để xác nhận gói tắt không xuất hiện. Test mock UI không chứng minh persistence hoặc quyền thật.

## Kiểm tra thực tế

- Giải nén không tương tác bằng Python vào thư mục mới `/workspace/wk`; môi trường không có unzip. Đọc AGENTS.md, AI_HANDOFF.md, roadmap.md và tài liệu bàn giao.
- Kiểm tra executable không tìm thấy Bun; chuỗi baseline dừng ở `command -v bun`, không đến lệnh cài hay chạy test. Không cài/tải package/tool, không tạo node_modules.
- Chưa chạy Vitest, tsc, lint, build:node hoặc smoke local. Không có kết quả pass để báo; patch này chưa nghiệm thu.
- `git diff --check` không báo lỗi. `git apply --cached --check` bằng index tạm đọc từ HEAD b66f773 thành công. Đây chỉ là kiểm tra Git, không thay thế gate.
- Patch được xuất ngay khi có thay đổi đầu tiên và làm mới sau từng bước, gồm file mới bằng `git add -N`.

## Hark còn phải làm

1. Áp patch sạch trên HEAD đích, rà diff rồi chạy tsc, toàn bộ test (gồm B8 và ba file test mới), build:node.
2. Smoke admin local: danh sách → sửa giá → lưu → tải lại; sửa câu hỏi brief → lưu → xem trước; add-on, trạng thái, giá lỗi và lỗi RPC/retry.
3. DB local trống: bấm khởi tạo 3 gói → sửa giá/vòng một gói → tắt → xác nhận khách không thấy gói; thử lại khởi tạo không reset dữ liệu.
4. Kho rỗng/có dữ liệu: chỉ một nút thêm ngoài modal; tìm kiếm không khớp, thêm/sửa sản phẩm thật; kiểm ở 360px và desktop, bàn phím/link tab/deep link.
5. Chỉ commit sau khi cả sáu gate của issue đạt. Không có credential hoặc SQL đang chờ.
