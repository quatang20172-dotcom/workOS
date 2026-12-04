# B9 · AgentRun Cloud — chờ Hark nghiệm thu

HEAD đầu vào: `4c47d3f`. Patch: `batch-b9.patch`, tạo sớm sau thay đổi đầu tiên và cập nhật qua từng bước. Chưa tạo commit vì chưa qua gate.

## File đã đổi và lý do

- `src/workos/lib/runtime-config.ts`: thêm kind/label AgentRun Cloud, binding env server và cho phép runtime không có URL để dùng fallback.
- `src/workos/lib/modules.ts`: thêm `remoteCostUsd` vào JSON AgentRun; không dùng trường cost credit Lovable cho USD.
- `src/workos/server/ai/agentrun.server.ts`: adapter run API thật qua Bearer auth, HTTPS/DNS screening và chặn redirect; inventory probe, tạo đúng một run, poll có backoff, validate trạng thái/kết quả, hủy và timeout 110 giây, 402 tiếng Việt; không đưa raw provider/transport error vào lỗi.
- `src/workos/server/ai/external-runtime.server.ts`: dispatch probe/execute/stop AgentRun; token dùng kho mã hóa hiện có, remote cancel nhận run ID riêng.
- `src/workos/server/ai/module-ai.server.ts`: fallback AgentRun cho văn bản khi không có key provider cũ; vẫn kiểm aiEnabled/paused, không retry hoặc fallback khi thất bại, không giả lập Studio tool calling.
- `src/workos/server/actions/modules.ts`: lưu remote ID ngay sau create và cost khi có thay đổi; cancel/pause bằng remote run ID, giữ metadata khi lỗi, đọc agent ID env nếu dữ liệu agent cũ chưa có ID.
- `src/workos/legacy/screens/admin/ModuleAgents.tsx`: chọn AgentRun, URL mặc định, ẩn port/endpoint, token masked, ghi chú credit/trần giữ chỗ và cấu hình agent_id.
- `src/workos/server/ai/agentrun.test.ts`: test Vitest mock fetch cho inventory/401/agent thiếu, stored token/redirect, completed/string/object/cost/backoff, failed/cancelled/402, active false, timeout/cancel không xác nhận, input_required, stop theo run ID, clamp, không chuyển env key sang host form, module provider selection/priority/AI-off/no fallback.
- `docs/runtime-connections.md`, `DEPLOY.md`: cấu hình, env, API, giới hạn và vận hành.
- `docs/handoff/batch-b9.md`: bàn giao này.

## Quyết định và giới hạn

1. Không có trạng thái resumable trong hợp đồng AgentRun hiện tại của Studio. Hết 110 giây thì yêu cầu hủy và báo lỗi kèm remote ID, không báo hoàn tất hoặc tự tạo lượt thay thế. `input_required` cũng được hủy với thông báo chưa hỗ trợ tiếp tục. Hủy lỗi phải kiểm tra dashboard AgentRun trước khi retry.
2. Run ID được lưu ở `gatewayRunId`; chi phí số USD hợp lệ lưu ở `remoteCostUsd` (nhận số trực tiếp hoặc object có total_cost_usd/cost_usd/total_usd/usd). Shape cost chưa biết giữ unknown, không chuyển thành credit Lovable. ID/cost vẫn còn trong run lỗi. Các màn thống kê credit hiện có không cộng USD.
3. Danh sách agent chấp nhận array hoặc envelope agents/data, ID là agent_id/id. Kết quả chấp nhận string hoặc object có text/content/output là string; object không biết bị từ chối an toàn. Cần kiểm chứng contract thực tế bằng credential trước production.
4. Env fallback: AGENTRUN_BASE_URL (mặc định https://api.agentrun.ai), AGENTRUN_API_KEY, AGENTRUN_AGENT_ID, AGENTRUN_MAX_COST_USD (0.5; clamp 0.05–5). Key env không gửi tới URL cấu hình riêng của runtime; URL riêng cần stored/supplied token riêng. Form hiện yêu cầu nhập token cho runtime cấu hình riêng.
5. Ưu tiên key cũ giữ nguyên kể cả AI_API_KEY. Fallback moduleAI chỉ hỗ trợ văn bản; có Studio tools thì báo lỗi rõ trước dispatch. Workforce cần chọn runtime AgentRun riêng và cấu hình tools/quyền trên AgentRun. Không đổi streaming aiFeedback cũ.
6. Inventory success không chứng minh inference/billing/cancel hoạt động. Không có credential thật trong run này, không gọi API ngoài thật, không claim tích hợp đã chạy. Prompt không giới hạn quyền tool ở remote agent.
7. Mất kết nối lúc create có thể để lại run mà Studio chưa biết ID. Process chết trước cancel cũng có thể để lại remote run. Không retry ngầm. Poll kiểm active giữa request; một request có thể chờ đến 15 giây trước khi kiểm lại. DNS screening không phải DNS pinning. Giới hạn 110 giây là thời gian chờ thực thi, hủy có thể cần thêm tối đa 15 giây.
8. Không sửa SQL/migration, generated files, payload engine, file route hay secret. Không cài/download công cụ hoặc package, không tạo node_modules.

## Kết quả xác minh

- Giải nén không tương tác bằng Python vào folder mới vì không có unzip; xác nhận HEAD 4c47d3f.
- Đã đọc AGENTS.md, AI_HANDOFF.md, roadmap.md, docs/handoff và code/tài liệu runtime.
- Baseline bắt buộc theo hướng dẫn cấp cao `bun install && bun run test` dừng ngay do `bun: command not found` (127), chưa có cài đặt xảy ra.
- Gate cuối `bun run test`, `bun run build:node`, `bunx tsc --noEmit` đều dừng do thiếu executable (127). Không có test/typecheck/build thực sự chạy hoặc kết quả pass. Không có smoke browser.
- `git diff --check` sạch. Apply-check patch với index tạm từ HEAD và danh sách output được xác minh khi đóng gói.

## Hark cần làm

Áp patch từ HEAD 4c47d3f; chạy TypeScript, toàn bộ Vitest và build:node; rà diff trước commit. Smoke form runtime (bao gồm giữ token, đổi nền tảng/host, mobile), kiểm agent có/không có trong tài khoản, chạy text completed/failed/402, hủy khi đang queued/working và pause runtime; kiểm gatewayRunId/remoteCostUsd còn khi lỗi/reload. Test thời gian chờ và cancel không xác nhận, kiểm remote dashboard không còn việc sau khi hủy. Với env-only, kiểm moduleAI và thứ tự provider cũ. Dùng agent cô lập, credit thật, không bật tool nhạy cảm. Không cần Long cấp secret trong issue công khai; cấu hình qua deployment secrets để smoke.
