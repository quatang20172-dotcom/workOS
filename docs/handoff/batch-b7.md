# B7 · Bộ nghiệm thu xuyên vai trò — chưa nghiệm thu

Đầu vào: `workos-be96b6a.zip`, HEAD `be96b6a`. Không tạo commit khi chưa qua gate.

## Thay đổi

- `src/test/acceptance/seed.ts`: helper đăng ký tài khoản qua registry thật, dùng catalog local seed
  sẵn có và danh tính/credit theo script seed hiện hữu. Dựng vai trò manager, staff hạn quyền,
  membership/profile partner và credit bằng backend chỉ trong fixture; không chạy script có side effect.
- `src/test/acceptance/cross-role.test.ts`: 6 test Vitest qua registry và local backend thật;
  mock filesystem có default export; mỗi test có cache/module/env và thư mục .data ảo riêng.
  Phủ luồng chính, QC/Inbox, capture/pin/timecode, lượt sửa, sửa nhỏ, quyền khách/partner/staff,
  trả đủ mới tải original, replay quyết định/intent, stale expected và rollback khi rename lỗi.
- `docs/acceptance.md`: tiêu chí và lệnh Hark chạy, giới hạn bằng chứng và smoke tay
  ở 360px, media hợp lệ, signed URL thật, Supabase thật.

## Quyết định

- Không mock action, payload, auth hoặc planner. Truy cập action bằng registry được ép kiểu về
  hợp đồng export thật để TypeScript kiểm tra lời gọi.
- Dùng credit seed cho cọc/final, không mô phỏng cổng thanh toán hoặc giao dịch ngoài.
- Custom brief dùng version 2 vì catalog fallback đã ở version 1.
- “Nhận job” được kiểm qua phân công reviewer manager rồi manager upload/submit theo API hiện hữu;
  không tạo workflow nhận việc nhân sự mới trong B7.
- Fault stale expected kiểm ở RPC backend thật vì action tự lấy expected; không mở API cho client
  điều khiển snapshot. Kiểm sai version bổ sung qua action registry.
- Chưa có lỗi production được xác nhận bằng chạy test; không sửa server, engine hay SQL.
  Không cần đề xuất SQL cho thay đổi này.

## Kết quả kiểm tra

- Giải nén Python không tương tác vào thư mục mới; HEAD đúng `be96b6a`.
- Bun không có. Lệnh baseline bắt buộc `bun install && bun run test` dừng ngay với
  `bun: command not found` (127); không có cài đặt hay tải package nào xảy ra, không tạo node_modules.
- Vitest, tsc và build chưa thực thi được; **không có kết quả pass của B7**.
- Chỉ rà tĩnh hợp đồng action, fixture và diff; kiểm tra Git whitespace/tính áp patch ghi trong
  comment bàn giao. Đây không thay thế typecheck, test, build.
- Patch được xuất từ thay đổi đầu tiên, refresh sau mỗi bước; gồm file mới nhờ `git add -N`.

## Hark còn phải làm

1. Áp patch sạch lên HEAD mục tiêu, chạy test acceptance riêng, tsc, toàn bộ test và build:node.
   Bộ test mới chưa chạy nên vẫn có rủi ro lỗi runtime/type; sửa hoặc phản hồi trước khi commit.
2. Rà diff không có file sinh, migration, secret hoặc thay đổi production ngoài scope.
3. Smoke local bằng seed và làm toàn bộ phần smoke tay trong docs/acceptance.md.
4. Kiểm Supabase/storage và concurrent requests trong môi trường thử nghiệm riêng.
   Filesystem mock chỉ chứng minh logic adapter trong một process, không chứng minh IO thật.
5. Chỉ khi đủ gate mới commit nhánh feat/b7 và nghiệm thu. Không có credential hoặc câu hỏi
   nghiệp vụ đang chặn việc áp patch; phần còn lại là kiểm chứng.
