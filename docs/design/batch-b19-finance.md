# B19 · Hub tài chính

Mục tiêu: xem tiền thu, giao dịch, chi phí AI và báo cáo tại một hub dùng hash router hiện có.

```mermaid
flowchart LR
  Hub[Tài chính] --> Overview[Tổng quan]
  Hub --> Payments[Giao dịch & đối soát]
  Hub --> Costs[Chi phí AI]
  Hub --> Reports[Báo cáo]
  Payments --> Receipt[Biên nhận đơn hàng]
  Costs --> Confirm[Xác nhận chốt tháng]
```

Wireframe: H1 Tài chính → bốn link tab cuộn ngang → H2 tên tab. Tổng quan: StatRow bốn chỉ số → biểu đồ ngày → giao dịch gần đây. Giao dịch: tìm mã + trạng thái → bảng cuộn ngang → đối soát và biên nhận. Chi phí: báo cáo credit thật → BillingPanel. Báo cáo: bảng dịch vụ + CSV → hoạt động 12 tháng + ngưỡng HKD; bỏ bar và khối sales trùng.

Trạng thái: bảng rỗng có thông báo; RPC chi phí/hoạt động có loading, lỗi và cập nhật; lỗi đối soát/biên nhận hiển thị role=alert. Chốt tháng cần xác nhận và khóa khi đang gửi. finance.read không có finance.manage chỉ đọc.

Biểu đồ giữ 7/30/90 cột ngày; nhãn mỗi 1/5/14 ngày, tối đa 8 nhãn trong hàng riêng, khoảng trống cố định với legend. Nhãn dd/MM theo giờ Việt Nam, không cắt chữ; tooltip có số tiền qua vnd(). Bảng dài cuộn ngang ở 390px; tab có aria-current, bộ lọc có label, H2 xuất hiện trước H3.

HEAD chưa có RA1 hoặc work/plans/runtime-admin-upgrade.md. Không quy đổi credit/token thành VNĐ: Chi phí AI hiện “Chưa xác nhận”; biên lãi và chuỗi chi phí chỉ là ước tính theo tỷ lệ dịch vụ kế thừa, ghi rõ trên UI. Chưa nghiệm thu responsive thực tế.
