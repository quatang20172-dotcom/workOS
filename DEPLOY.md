# Hướng dẫn Triển khai Self-Hosted — WorkOS / AI Studio

Tài liệu này hướng dẫn từng bước triển khai **WorkOS / AI Studio** lên hạ tầng độc lập (VPS / Docker / Supabase tự host hoặc Supabase Cloud).

---

## 1. Chuẩn bị Biến Môi trường (`.env`)

Copy file mẫu [.env.example](.env.example) thành `.env` và điền đầy đủ thông tin:

```bash
cp .env.example .env
```

Các biến quan trọng bắt buộc:
- **Supabase**: `SUPABASE_URL`, `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, và các biến `VITE_SUPABASE_*` tương ứng.
- **Database Migration**: `DATABASE_URL` (chuỗi kết nối PostgreSQL trực tiếp để chạy migration SQL).
- **Mã hóa Credential**: `RUNTIME_CREDENTIAL_ENCRYPTION_KEY` (chuỗi hex 64 ký tự / 32 bytes):
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- **AI Provider**: Điền `OPENAI_API_KEY` (hoặc `LOVABLE_API_KEY`). Có thể tùy chỉnh `AI_GATEWAY_URL` và `AI_MODEL` nếu dùng OpenAI-compatible gateway riêng.
- **Thanh toán tự động (Tùy chọn)**: `SEPAY_API_KEY` (nếu dùng SePay), `PAYOS_CHECKSUM_KEY` (nếu dùng payOS), hoặc `PAYMENT_WEBHOOK_SECRET`.

---

## 2. Khởi tạo & Cập nhật Cơ sở Dữ liệu

Cài đặt dependencies và chạy toàn bộ SQL migration trong `drizzle/migrations/` (hỗ trợ chạy lặp lại an toàn, tự động bỏ qua các file đã áp dụng):

```bash
bun install
bun run db:migrate
```

---

## 3. Chạy Production với Docker (Khuyên dùng cho VPS)

```bash
docker compose up -d --build
```

Hoặc chạy trực tiếp bằng Bun trên VPS (không cần Docker):

```bash
bun run build:node
bun run start
```

Kiểm tra trạng thái dịch vụ:
```bash
curl http://127.0.0.1:3000/api/health
# Kết quả: {"ok":true,"status":"healthy","timestamp":"..."}
```

---

## 4. Thiết lập Quản trị viên & Thanh toán VietQR

1. **Tài khoản Admin đầu tiên**: Mở ứng dụng trên trình duyệt, đăng ký/đăng nhập bằng tài khoản đầu tiên. Hệ thống tự động gán quyền `admin` cho hồ sơ đầu tiên được tạo; các tài khoản đăng ký sau mặc định là `customer`.
2. **Cấu hình VietQR**: Vào trang **Admin → Cài đặt**, điền:
   - **Ngân hàng** (VD: `MB Bank`, `Vietcombank`, `Techcombank`, `ACB`, ...)
   - **Số tài khoản** & **Chủ tài khoản**
   - Hệ thống sẽ tự động hiển thị mã QR VietQR chuẩn Napas tại trang thanh toán của khách hàng.
3. **Cấu hình Webhook Tự động Gạch nợ**:
   - Trỏ Webhook từ **SePay** hoặc **payOS** về địa chỉ:
     `POST https://<domain-cua-ban>/api/webhooks/payment`
   - Đối với **SePay**: cấu hình Authorization `Apikey <SEPAY_API_KEY>` khớp với `.env`.
   - Đối với **payOS**: cấu hình `PAYOS_CHECKSUM_KEY` khớp với Checksum Key trên cổng payOS.
   - Khi khách hàng quét mã VietQR chuyển khoản đúng nội dung (`TT-...`), hệ thống tự động đối soát, kích hoạt đơn hàng / cộng Credit / mở khóa tài nguyên ngay lập tức.


## 5. AgentRun Cloud (dùng credit AgentRun)

Không cần `OPENAI_API_KEY` cho các lời gọi văn bản ngắn qua `moduleAI` nếu server đã có:

| Biến server-only | Ý nghĩa |
| --- | --- |
| `AGENTRUN_API_KEY` | Khóa API AgentRun; cấp qua secret của môi trường triển khai, không commit hoặc dùng tiền tố `VITE_` |
| `AGENTRUN_AGENT_ID` | `agent_id` thật được cấp quyền trong tài khoản AgentRun |
| `AGENTRUN_BASE_URL` | Tùy chọn; mặc định `https://api.agentrun.ai`, không thêm `/v2`; cần HTTPS công khai |
| `AGENTRUN_MAX_COST_USD` | Trần giữ chỗ mỗi run; mặc định `1`, clamp `1`–`5` USD (AgentRun Cloud yêu cầu tối thiểu 1 USD ở effort low) |

Thứ tự provider cũ giữ nguyên: Lovable → OpenAI → Gemini → AI_API_KEY → AgentRun. Không retry hoặc chuyển provider khi lỗi. AI đang tắt hoặc bị tạm dừng vẫn chặn dispatch. HTTP 402 có nghĩa không đủ credit AgentRun để giữ chỗ chi phí; cần nạp credit trước khi chạy lại. Chi phí tính vào credit AgentRun; mỗi lượt giữ tạm trần chi phí.

Đối với workforce, vào **Admin → Agent → Runtime**, chọn **AgentRun Cloud**, giữ gateway mặc định và nhập API token. Khóa này được lưu mã hóa bằng `RUNTIME_CREDENTIAL_ENCRYPTION_KEY` như các runtime khác. Cấu hình `agent_id` trên từng agent, kiểm tra runtime và agent rồi mới chạy. URL cấu hình riêng cần khóa riêng; fallback env chỉ dùng khi runtime không có URL. Form không hiển thị khóa env.

Studio chờ tối đa 110 giây rồi yêu cầu hủy và báo lỗi kèm remote run ID; chưa hỗ trợ tiếp tục `input_required`. Khi hủy chưa được xác nhận hoặc mất kết nối lúc tạo run, kiểm tra dashboard AgentRun trước khi chạy lại để tránh trùng chi phí. `gatewayRunId` và `remoteCostUsd` được lưu trên JSON run hiện có, không cần migration.

Adapter này chỉ chuyển văn bản. Không chuyển Studio MCP/tool calling sang AgentRun; cấu hình quyền/công cụ của remote agent tại AgentRun. Luồng streaming `aiFeedback` cũ chưa chuyển provider. Chi tiết: [runtime-connections.md](docs/runtime-connections.md#agentrun-cloud).
