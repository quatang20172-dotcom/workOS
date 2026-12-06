# RA1 / RA1B · Sổ chi phí AI, trần USD và số dư AgentRun

Base `f5b12d0a1b580df5a1e783f5554d8bfa946840a6` (`wip-ra1-n1-e1` tại thời điểm lấy mã). RA1 đã có ledger, tổng hợp, cài đặt, thẻ Credit và lịch sử USD/VND. RA1B hoàn thiện kiểm thử và vá kiểm tra trước khi nhận lượt. Không sửa SQL/migration, file sinh tự động, route, review/export/audit hay thêm thư viện.

## Thay đổi

- `src/workos/server/ai/module-ai.server.ts`: bắt buộc khai báo `source`; các nhánh chat bán hàng, chat công khai, thử kiến thức và bộ nhớ đều đã truyền nguồn. Khoản kiểm tra trước dispatch cũng giới hạn mức gửi AgentRun. Một kết quả hoặc lỗi không bị thay thế nếu ghi ledger thất bại; lỗi ledger là best effort.
- `src/workos/server/actions/modules.ts`, `src/workos/server/collections/ai-spend-policy.ts`: đọc lại số liệu trước Studio admission thay vì tái dùng ảnh chụp từ đầu lượt; phần còn giữ chỗ được tính vào mức đã phân bổ. Khi đã phân bổ hết, chặn cả lượt không yêu cầu giữ chỗ mới. Workforce không gửi cap AgentRun cao hơn khoản đã giữ ở Studio.
- `src/workos/server/ai/agentrun.test.ts`, `src/workos/server/actions/module-completion.test.ts`: kiểm ledger thành công/lỗi, lỗi ghi ledger không đổi kết quả, USD từ lượt lỗi, `/v2/usage` đầy đủ/null/401/lỗi mạng/sai schema, không lộ khóa qua kết quả/lỗi/log, cache đồng thời/đúng 5 phút/tách theo host và token.
- `src/workos/server/actions/knowledge-runtime.test.ts`, `src/workos/server/actions/settings-b21.test.ts`: kiểm hai cap với 429, khoản giữ chỗ phát sinh trước admission, đúng bằng trần, cảnh báo credit/quyền đọc, tin nhắn lịch sự cho khách không gọi provider và biên dữ liệu cài đặt (gồm 0/10.000/10.001 USD, tỷ giá 9.999/40.001, PCT sai).
- `src/test/acceptance/ai-budget.test.ts`: qua registry và local adapter, admin thiết lập hai cap; kiểm chặn riêng từng cap, không có run lưu hay fetch. Chỉ mô phỏng filesystem/kết nối runtime fixture, không sửa bộ test nghiệm thu đơn hàng.
- `src/workos/legacy/components/AiSpendStatus.test.tsx`: xác nhận cảnh báo gần hết credit, không giả số dư khi thiếu và làm tròn VND sau quy đổi. Giữ nguyên UI tiếng Việt và vị trí màn hình RA1.
- `docs/external-tools-and-costs.md`, `docs/proposals/runtime-budget-sql.md`: hướng dẫn vận hành và đề xuất admission nguyên tử, chưa có SQL thực thi.

## Kiểm chứng và phần còn lại

- Đã rà mã nguồn; `git diff --check HEAD` sạch và `git apply --cached --check` thành công với index tạm từ base. **Không chạy** Vitest, TypeScript, lint, build hoặc smoke; không cài gói. Hark áp patch, chạy kịch bản RA1B, sau đó chạy gate TypeScript, toàn bộ Vitest và `build:node`.
- Smoke: đặt cap agent dưới mức giữ chỗ (mặc định 1 USD), chạy → 429; bỏ cap agent, đặt cap Studio thấp và bật chặn → 429; tắt chặn → app không chặn theo cap Studio. Kiểm chat công khai hiện lời mời liên hệ shop, thẻ credit (đủ/thấp/không có quyền/null), thứ tự hiển thị USD và VND, thao tác ở 360px. Kiểm `/v2/usage` bằng tài khoản thử nghiệm thật qua deployment secrets; run này không gọi dịch vụ thật.
- Giữ hành vi RA1: lỗi `moduleAI` kể cả khi bị chặn được lưu với `ok: false`, không có USD nếu chưa được báo. Public chat trả HTTP 429 với lời nhắn cho khách; request vẫn qua giới hạn tần suất. `agent-runs` tính theo tháng UTC lúc tạo; cap Studio không dựa trên số dư AgentRun. Cache là theo tiến trình, không chia sẻ giữa worker.
- Kiểm USD hiện là best effort, chưa nguyên tử giữa các request. Khoản giữ chỗ của `moduleAI` không được lưu trong lúc đang chạy; giá chưa rõ và lần ghi ledger lỗi có thể làm tổng USD thấp hơn thực tế. Không thay đổi xử lý lượt đang chạy vượt tháng hoặc tiền chưa xác nhận khi hủy; đối soát theo remote run ID. Đọc đề xuất SQL trước khi triển khai cam kết hard stop đồng thời.
