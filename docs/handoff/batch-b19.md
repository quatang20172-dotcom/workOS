# B19 · Tài chính & Báo cáo — chờ Hark nghiệm thu

Đầu vào: workos-f76c6ac.zip, HEAD f76c6ac. Không tạo commit. Patch gồm file mới bằng git add -N.

## Thay đổi

- legacy/nav.ts, App.tsx: thêm hai tab hash giao-dich và chi-phi-ai, giữ Tổng quan/Báo cáo và quyền từng tab. App chỉ thêm nhánh render, không đổi cấu trúc router.
- legacy/screens/admin/Finance.tsx: bốn StatRow; doanh thu là giá trị đơn đủ cọc theo ngày tạo, đã thu là VietQR theo paidAt, không cộng credit lần nữa. Chỉ có finance.read không nhận snapshot đơn nên doanh thu hiển thị dấu gạch, không giả định bằng 0. Biên lãi chỉ hiện khi đủ đơn để ước tính. Biểu đồ ngày có nhãn thưa, hàng legend riêng, recent payments; bảng tất cả giao dịch có lọc trạng thái/tìm mã, action đối soát cũ, lỗi hiển thị; biên nhận qua RPC cũ khi có quyền đọc đơn.
- legacy/components/AgentCostReport.tsx: H2 và trạng thái tải, giữ báo cáo credit/API thật hiện có.
- legacy/components/BillingPanel.tsx: xác nhận trước Chốt tháng, giữ finance.manage cho mọi nút ghi.
- legacy/screens/admin/Reports.tsx: bỏ bar trùng và toàn bộ khối sales/MRR cùng getModules; giữ bảng dịch vụ, Xuất CSV, OperationsReport 12 tháng và ngưỡng HKD đã có tại HEAD. Không sửa OperationsReport vì đã có H2 trước H3 và đủ 12 tháng.
- legacy/lib/finance-report.ts: tick thuần 7/30/90 ngày = bước 1/5/14, đầu kỳ theo giờ Việt Nam, CSV quote/escape và CRLF.
- finance-report.test.ts, Finance.test.tsx, Reports.test.tsx: test tick, múi giờ, escape CSV, bốn tab/quyền, không mount billing ở Tổng quan, bộ lọc, đối soát thành công/lỗi, receipt, quyền chỉ đọc và xác nhận chốt tháng; kiểm Reports không render bar/sales, 12 tháng và export.
- docs/design/batch-b19-finance.md: luồng, wireframe, trạng thái và accessibility trước khi sửa UI.

## Quyết định và giới hạn

HEAD không có RA1 hoặc work/plans/runtime-admin-upgrade.md. getAgentCostReport chỉ có credit/token và moneyMessage chưa xác nhận VNĐ. Vì vậy Chi phí AI hiện Chưa xác nhận; không quy đổi credit thành tiền. Biểu đồ chi phí và biên lãi vẫn dùng tỷ lệ dịch vụ kế thừa cộng phí cổng, ghi rõ ước tính; chưa có giá vốn thật. Gói tháng/tài nguyên hoặc đơn thiếu mapping chưa có ước tính model/tool, không hiện biên lãi khi thiếu đơn. Hark cần nối nguồn giá vốn RA1 sau khi có thay đổi đó; phần nghiệm thu giá vốn VNĐ chưa hoàn tất.

Biên nhận dùng printOrderReceipt/getOrderReceipt hiện có, chỉ cho đơn đã trả và quyền endpoint chấp nhận. finance.read đơn lẻ không được mở biên nhận vì endpoint/collection hiện cần quyền đọc đơn; không nới server access trong batch UI. Gói tháng và tài nguyên chưa có endpoint biên nhận riêng.

Không cần SQL; không sửa server, engine, migration, generated file hoặc secret. Không cài/tải package/tool, không tạo node_modules.

## Kiểm chứng thực tế

Không có Bun trong sandbox. Lệnh baseline bắt buộc bun install && bun run test dừng ngay với bun: command not found (127), trước khi cài bất kỳ gói nào. Lệnh kiểm cuối bun run test và bun run build:node cũng dừng vì thiếu Bun (127). Không có test/build thực sự chạy và không có kết quả pass. git diff --check sạch; kiểm áp patch bằng index tạm khởi tạo từ HEAD sẽ được ghi ở phần nộp. Không chạy tsc, lint hoặc smoke browser. Test mới chỉ được viết và rà tĩnh.

## Hark cần làm

1. git apply --check trên HEAD đích, tsc, toàn bộ test, build:node, rà diff trước khi commit.
2. Smoke local admin và staff chỉ finance.read: bốn tab theo quyền, filter/tìm mã, đối soát, biên nhận, chốt tháng hủy/xác nhận; lỗi RPC; kiểm không có nút ghi với quyền đọc.
3. Smoke 1280px/390px: kỳ 7/30/90 ngày, nhãn trục và legend, bảng cuộn ngang, keyboard, loading/empty/error. Chưa có bằng chứng nghiệm thu responsive thực tế.
4. Kiểm nguồn RA1 khi merge song song; thay ước tính tỷ lệ bằng giá vốn thật trong batch phù hợp. Số liệu HKD kế thừa chưa phải tư vấn hoặc quyết toán thuế.
