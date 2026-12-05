# B23 · Mobile, trợ năng và nghiệm thu IA

Đầu vào HEAD 7966747. Chưa nghiệm thu, chưa commit.

- App.tsx: giữ mobileTabsFor, dùng CountBadge trên bottom tab, tách sheet có nhóm;
  export Router để test render router thật. Không sửa Settings/Team/Login/Landing.
- MobileMoreSheet.tsx, lib/use-dialog-focus.ts, ui.tsx: dialog có tên, focus trap,
  Esc, trả focus, khóa cuộn nền và ưu tiên modal trên cùng; sheet có nút đóng.
- screens/client/Chat.tsx: brief dùng Modal chung để nhận đầy đủ xử lý focus.
- screens/client/Plans.tsx: sổ credit cuộn ngang trong khung có tên và tabindex.
- workos.css: target mobile tối thiểu 44px, giới hạn khung overflow-x-auto.
- dialog-focus.test.tsx: test focus vòng hai chiều, callback mới, modal lồng và sheet.
- acceptance/ia-nav.test.ts: render screen/router thật với store/RPC fixture rỗng,
  duyệt menu/mobile/tab sáu vai trò, một h1, alias và tab finance bị chặn.
- docs/acceptance.md: checklist 10 màn ở 360/390px và bước kiểm sau deploy.

Không cài package/tool, không tạo node_modules; không chạy test, tsc, lint hoặc build.
Không có kết quả pass. Hark phải chạy toàn bộ gate và smoke local/Render.
Test dùng fixture UI, không chứng minh quyền server hoặc tích hợp thật. Alias detail
chỉ kiểm ánh xạ, chưa render đơn dữ liệu thật. CSS kích thước và modal cần kiểm browser,
đặc biệt switch, checkbox, liên kết nội tuyến, resize desktop khi sheet đang mở.
StatusDot và các badge trạng thái hiện có giữ nhãn chữ, không đổi luật nghiệp vụ.
Không SQL, migration, file sinh, secret hoặc tích hợp mới; không cần đề xuất SQL.
