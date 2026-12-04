# AI Agent Handoff & Progress Document — WorkOS / AI Studio

> **Ngày cập nhật:** 2026-12-04  
> **Trạng thái dự án:** Sẵn sàng vận hành Production (100% tính năng cốt lõi hoàn tất · `26/26` test files passed · `136/136` tests passed · SSR Production Build sạch).

Tài liệu này cung cấp toàn bộ ngữ cảnh kiến trúc, lịch sử tiến trình đã triển khai, cấu trúc mã nguồn, tài khoản kiểm thử và hướng dẫn vận hành để bất kỳ **AI Agent** hoặc kỹ sư nào tiếp nhận đều có thể làm việc tiếp ngay lập tức mà không cần dò lại từ đầu.

---

## 1. Tổng quan Kiến trúc Kỹ thuật

- **Stack chính:** React 19, TypeScript, TanStack Start + Nitro SSR (`vite` v8), Tailwind CSS v4, Vitest, Bun.
- **Giao diện (Frontend):**
  - Toàn bộ màn hình chính nằm tại `src/workos/legacy/` (sử dụng hash-router tại `src/workos/legacy/router.ts`, mount qua `src/routes/index.tsx` → `src/workos/WorkOSApp.tsx` → `src/workos/legacy/App.tsx`).
  - **Quy tắc quan trọng:** Giữ `src/workos/legacy/` làm nguồn giao diện duy nhất (không tách lẻ sang file-based routes của TanStack Router).
- **Tầng RPC & Bảo mật (Server-only Access):**
  - Trình duyệt **không bao giờ** truy vấn bảng dữ liệu trực tiếp. Mọi thao tác đi qua `src/workos/rpc.functions.ts` (`workosRpc`) → `src/workos/server/registry.ts` → `src/workos/server/actions/*`.
  - Tầng CMS/Document Engine nằm tại `src/workos/server/payload-lite.ts`, thực thi đầy đủ phân quyền collection/field access, hooks `beforeChange`, default values và relations trên cấu trúc bảng JSONB (`app_docs`, `app_globals`).
- **Cơ chế Dual-Mode Database Backend (`src/workos/server/local-backend.server.ts`):**
  1. **Chế độ Production (Supabase PostgreSQL):** Tự động kích hoạt ngay khi biến môi trường `SUPABASE_SERVICE_ROLE_KEY` được cấu hình trong `.env`. Sử dụng `supabaseAdmin` cùng 7 hàm PL/pgSQL atomic (`drizzle/migrations/0000_*.sql` → `0007_*.sql`).
  2. **Chế độ Local Self-Contained (Mặc định khi dev/test độc lập chưa gắn Supabase):** Khi `SUPABASE_SERVICE_ROLE_KEY` trống, hệ thống tự động lưu trữ bền vững vào `.data/workos-db.json` (tự động reload theo `mtime`) và lưu file upload tại `.data/media/` (kèm signed URL qua `/api/local-media`), hỗ trợ đầy đủ cả 7 hàm RPC giao dịch atomic và xác thực mật khẩu băm `scrypt` + HMAC token.
- **Cơ chế AI Đa cổng (`src/workos/server/ai/module-ai.server.ts` & `src/workos/server/actions/aiFeedback.ts`):**
  - Tự động nhận diện theo thứ tự ưu tiên: `LOVABLE_API_KEY` → `OPENAI_API_KEY` → `GEMINI_API_KEY` (qua OpenAI-compatible endpoint chính thức của Google Gemini `gemini-2.5-flash`) → `AI_API_KEY` (kèm `AI_GATEWAY_URL` và `AI_MODEL` tùy chỉnh).

---

## 2. Tiến trình Đã Hoàn Thành (Changelog Chi Tiết)

### Giai đoạn 1: Sửa lỗi Logic Cốt lõi & Đồng bộ Dữ liệu
1. **Sửa lỗi SQL CAS cho Hóa đơn Shop (`sales-invoices`):**
   - Bổ sung `'sales-invoices'` vào whitelist của hàm PL/pgSQL `workos_compare_document` tại `drizzle/migrations/0007_allow_sales_invoices_compare.sql` (và đồng bộ trong `0004` + `local-backend.server.ts`), khắc phục lỗi 500 khi kế toán xác nhận thanh toán hóa đơn shop (`markSalesInvoicePaid`).
2. **Mở khóa Thanh toán Cọc bằng Credit & Kết hợp (`Credit + VietQR`):**
   - Tại `src/workos/legacy/screens/client/QuoteDetail.tsx` và `src/workos/server/actions/payment.ts`:
     - Hỗ trợ trả 100% cọc bằng Credit (`payManagedDepositWithCredit`) khi `credit >= depositAmount`.
     - Hỗ trợ trả kết hợp (`payManagedPartialDepositWithCredit`) khi `0 < credit < depositAmount`: trừ hết phần Credit hiện có, ghi sổ `credit-transactions` và cập nhật yêu cầu VietQR đúng bằng phần tiền còn thiếu.
3. **Đồng bộ Nhãn (`tags`), Ghi chú (`note`) Khách hàng & Báo cáo Sales Workspaces:**
   - Thêm trường `tags` và `note` vào `src/workos/server/collections/Users.ts`, ánh xạ vào `snapshot.ts`, tạo RPC `updateManagedCustomer` trong `src/workos/server/actions/staff.ts` (kèm unit test `staff-customer.test.ts`).
   - Kết nối `Customers.tsx` và `Reports.tsx` với `getModules()` để hiển thị dữ liệu thực từ `sales-workspaces` (MRR, leads, tổng hội thoại).
4. **Đồng bộ 100% Lịch sử Đơn hàng (`events`), Visual Review (`revisions`) & Hỏi-Đáp (`input_required`) lên Server:**
   - Mở rộng `src/workos/server/collections/Orders.ts` lưu bền vững `events` và `inputRequest`.
   - Sửa `src/workos/server/actions/snapshot.ts` để **cả Staff/Admin lẫn Customer** đều nhận đầy đủ các ghim nhận xét (`review-comments`), lịch sử `events` và câu hỏi Q&A.
   - Bổ sung RPC `askManagedOrderInput` và `answerManagedOrderInput` trong `src/workos/server/actions/commerce.ts`, nối trực tiếp vào `OrderDetail.tsx` (phía khách) và `Jobs.tsx` (phía Studio).

### Giai đoạn 2: Hạ tầng Self-Host, VietQR & Webhook Tự động
1. **Database Migration & Docker Production:**
   - Tạo `scripts/migrate.ts` (`bun run db:migrate`) chạy idempotent toàn bộ SQL trong `drizzle/migrations/` với bảng theo dõi `_workos_migrations`.
   - Tạo `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`, `DEPLOY.md` và endpoint `GET /api/health` tại `src/server.ts`.
   - Thêm script `bun run build:node` (`NITRO_PRESET=node-server vite build`) và `bun run start`.
2. **Hiển thị Mã QR VietQR Chuẩn Napas & Webhook SePay / payOS:**
   - Tạo `src/workos/lib/vietqr.ts` ánh xạ ngân hàng Việt Nam sang mã VietQR và hiển thị ảnh QR động trên `src/workos/legacy/screens/client/Payment.tsx`.
   - Tạo `src/workos/lib/payment-gateway.ts` (kèm unit test `payment-gateway.test.ts`) và `src/workos/server/payment-webhook.server.ts` gắn tại `POST /api/webhooks/payment`: xác thực chữ ký HMAC-SHA256 của **payOS** (`PAYOS_CHECKSUM_KEY`) và API Key của **SePay** (`SEPAY_API_KEY`), tự động đối soát mã tham chiếu `TT-...` idempotent và kích hoạt đơn hàng / gói tháng / tài nguyên số.

### Giai đoạn 3: Hoàn thiện Vận hành AI Workforce & Dọn dẹp Giao diện
1. **Điều phối Thực thi ngay trên Bảng việc (`Jobs.tsx`):**
   - Gắn `OrderExecutionPanel` vào chi tiết đơn hàng trên Bảng việc Admin: cho phép giao đơn trực tiếp cho AI Agent chạy bản nháp (`runAgent`), gửi câu hỏi Q&A cho khách, hoặc đẩy đơn sang sàn Đối tác Freelancer (`postPartnerOffer` tự động ẩn email/SĐT khách).
2. **Khởi tạo sẵn Đội ngũ 4 AI Agent chuẩn Studio (`bootstrapStudioWorkforce`):**
   - Khởi tạo sẵn `AI Studio Gateway` cùng 4 Agent chuyên trách (**Mai** · Thiết kế & Social, **Khoa** · Video 9:16, **Minh** · Landing Page, **Lan** · Kiểm định QC).
3. **Dọn dẹp Codebase & Tối ưu Bố cục Màn hình Rộng:**
   - Xóa bỏ 12 file màn hình prototype cũ không còn sử dụng trong `src/workos/legacy/screens/`.
   - Tối ưu căn giữa khung `Page` (`1440px`) và ưu tiên cụm thẻ KPI lên đầu trang `AdminDashboard.tsx`.

---

## 3. Lịch sử Git Commits

- `0e303b9` — `feat: complete Phase 1 bug fixes, credit deposit, customer tags and note sync, order QA form, self-hosted AI fallback`
- `1c90919` — `feat: add self-hosted deployment, db:migrate, VietQR rendering, and SePay/payOS payment webhook`
- `b10d864` — `feat: add automatic local persistent backend and auth fallback when SUPABASE_SERVICE_ROLE_KEY is absent`
- `f31cc84` — `feat: add db:seed-accounts script and mtime reload for local backend`
- `378e6b0` — `fix: streamline single-step localSignIn RPC and pass localToken in payload`
- `87aae0c` — `feat: complete production persistence for order events/QA/revisions, hybrid credit+QR deposit, Studio AI workforce bootstrap, Gemini AI support, and remove legacy prototype screens`
- `e445922` — `style: center wide-screen page layout and prioritize KPI cards on AdminDashboard`

---

## 4. Hướng dẫn Khởi chạy & Tài khoản Kiểm thử (Local Mode)

### Các câu lệnh chính
```bash
# 1. Cài đặt thư viện
bun install

# 2. Khởi tạo 4 tài khoản test & đội ngũ 4 AI Agent (idempotent)
bun run db:seed-accounts

# 3. Chạy máy chủ phát triển
bun run dev

# 4. Chạy toàn bộ bộ kiểm thử (26 files / 136 tests)
bun run test

# 5. Build & chạy bản Production Node/Bun SSR
bun run build:node
bun run start
```

### Tài khoản kiểm thử có sẵn (trong `.data/workos-db.json`)
| Vai trò | Đường dẫn | Email | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Admin Studio** | `/#/admin/dang-nhap` | `admin@aistudio.vn` | `Admin@123456` | Toàn quyền hệ thống |
| **Điều phối viên** | `/#/admin/dang-nhap` | `manager@aistudio.vn` | `Staff@123456` | Quản lý việc, duyệt nháp, agent |
| **Khách hàng** | `/#/dang-nhap` | `khach@mocan.vn` | `Khach@123456` | Quán Cà Phê Mộc An · Có sẵn **5.000.000đ Credit** |
| **Đối tác** | `/#/doi-tac` | `partner@aistudio.vn` | `Partner@123456` | Freelancer active · chia sẻ doanh thu 70% |

---

## 5. Lưu ý Quan trọng Dành cho Agent AI Tiếp Theo

1. **Không sửa các file auto-generated:** Các file có dòng đầu `// This file is automatically generated. Do not edit it directly.` trong `src/integrations/supabase/*` và `src/routeTree.gen.ts` không được sửa tay. Mọi tùy biến kết nối DB đều đi qua `src/workos/server/local-backend.server.ts`.
2. **Bảo mật khóa bí mật:** Không bao giờ đưa `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `LOVABLE_API_KEY`, `SEPAY_API_KEY` hay `PAYOS_CHECKSUM_KEY` ra bundle trình duyệt (`VITE_*`).
3. **Các hướng có thể phát triển tiếp theo (nếu chủ dự án yêu cầu):**
   - Gắn khóa `OPENAI_API_KEY` hoặc `GEMINI_API_KEY` thật vào `.env` để chạy thử luồng sinh nội dung AI thực tế của 4 Agent (**Mai**, **Khoa**, **Minh**, **Lan**).
   - Triển khai lên VPS thực tế qua `docker compose up -d --build` + gắn tên miền HTTPS + trỏ Webhook từ SePay/payOS về `https://<domain>/api/webhooks/payment`.
   - Tích hợp thêm kênh thông báo Zalo ZNS / Telegram Bot / Email SMTP khi có bản nháp mới hoặc khi đơn hàng cần khách trả lời Q&A.
