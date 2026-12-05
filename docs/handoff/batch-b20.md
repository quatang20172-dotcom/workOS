# B20 · Khách hàng — chờ Hark chạy cổng kiểm

Đầu vào: ZIP workos-f76c6ac.zip, HEAD f76c6ac. Chưa tạo commit, chưa nghiệm thu.

## Đã thay đổi

- `src/workos/legacy/screens/admin/Customers.tsx`: danh sách dùng ListToolbar, tìm tên/email/SĐT/người liên hệ, kết hợp nhãn/gói, sắp theo chi tiêu/hoạt động/tên; Ngành trống hiển thị “—”, tránh lặp người liên hệ trùng tên doanh nghiệp; xuất CSV theo danh sách đã lọc/sắp.
- Chi tiết dùng DetailLayout trong luồng trang, giữ sidebar; tab URL `thong-tin`, `don-bao-gia`, `thuong-hieu`, `credit`, `tro-ly-ban-hang` (khi có workspace và sales.manage). Link không có tab hoặc tab sai mặc định Thông tin. Nhãn/ghi chú dùng action hiện hữu, giữ lỗi và khóa khi lưu; Thương hiệu luôn staff + readOnly.
- Tab đơn và báo giá đều lọc chính xác customer ID; sổ credit cũng theo customer ID. Điều chỉnh chỉ hiện với customers.credit; hộp xác nhận có khách/số tiền/lý do và checkbox, khóa khi gửi; đồng bộ snapshot sau RPC. Mở hội thoại trỏ đúng `#/admin/hop-thu/hoi-thoai/<id>`; đặt mật khẩu dùng action B13 với customers.read + settings.manage.
- `src/workos/legacy/App.tsx`: truyền tab sâu vào Customers (một dòng).
- `src/workos/legacy/lib/customers.ts`: lọc thuần và CSV có BOM/CRLF, escape dấu nháy/chống công thức spreadsheet, thu hồi object URL.
- `docs/design/batch-b20-customers.md`: luồng, wireframe và trạng thái trước khi sửa màn.

## Kiểm chứng

Không cài/tải package hay công cụ, không tạo node_modules. Không chạy test, tsc, lint, build hoặc smoke; không có kết quả pass để báo. Test mới và kiểm tra Git sẽ được liệt kê sau khi rà cuối. Patch đã xuất từ thay đổi đầu tiên và refresh sau mỗi phần.

Không đổi server, SQL/migration, engine, file sinh tự động hay secret; không cần đề xuất SQL. Không sửa ModuleSales/BrandKits mà tái sử dụng chế độ staff sẵn có.

## Hark còn phải làm / giới hạn

- Chạy đủ apply-check, tsc, toàn bộ Vitest, build:node, rà diff và smoke trước commit; patch chưa được nghiệm thu.
- Smoke khách seed: mở link cũ và link có tab, đổi tab/reload/back, sidebar, tìm + nhãn + gói, CSV, sửa nhãn/ghi chú, brand chỉ đọc, credit xác nhận và quyền hạn chế, mật khẩu tạm, hội thoại. Kiểm desktop/mobile, lỗi RPC và chuyển khách A/B.
- Các mutation dùng hợp đồng server hiện hữu; batch không bổ sung atomic SQL hoặc idempotency cho điều chỉnh credit. Nếu mất phản hồi sau ghi, tải lại sổ trước khi thử lại; không khẳng định chống gửi đồng thời từ nhiều phiên.
- Trợ lý bán hàng được tải qua getModules có kiểm quyền hiện hữu; lỗi tải có Thử lại. Nội dung tab tái sử dụng ModuleSales staff, bao gồm các thao tác staff theo quyền server hiện hữu.
