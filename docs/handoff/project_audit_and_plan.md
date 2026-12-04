# Báo cáo Phân tích & Kế hoạch Hoàn thiện Dự án WorkOS / AI Studio

## 1. Tổng quan Kiến trúc & Hiện trạng Kỹ thuật

Dự án **WorkOS / AI Studio** (được giải nén từ `figma-to-code-compass.zip`) là một nền tảng quản trị vận hành Studio sáng tạo kết hợp đội ngũ AI Agent, Cổng khách hàng, Cổng đối tác (Freelancer Marketplace) và Trợ lý bán hàng đa kênh cho chủ shop.

```mermaid
flowchart TD
    subgraph Client["Trình duyệt (React 19 + Hash Router #/)"]
        PortalClient["Cổng Khách hàng (#/app)"]
        PortalAdmin["Cổng Studio Admin (#/admin)"]
        PortalPartner["Cổng Đối tác (#/doi-tac)"]
        PortalShop["Cổng Nhân viên & Hóa đơn Shop (#/nv, #/cua-hang)"]
        PortalAgent["Console Vận hành Agent (#/agent)"]
        Widget["Widget Chat Công khai (#/w/:customer)"]
    end

    subgraph Server["TanStack Start SSR / Nitro Server Functions"]
        RPC["workosRpc (src/workos/rpc.functions.ts)"]
        Registry["17 Server Action Modules (src/workos/server/registry.ts)"]
        PayloadLite["Payload-Lite Document Engine (src/workos/server/payload-lite.ts)"]
        AIRuntime["AI & MCP Runtime Layer (src/workos/server/ai/*)"]
    end

    subgraph Database["Supabase / PostgreSQL + Storage"]
        AppDocs["Bảng public.app_docs & public.app_globals (JSONB)"]
        SQLFuncs["7 Hàm SQL Atomic & Advisory Lock (drizzle/migrations/*.sql)"]
        Storage["Bucket app-media (Signed URLs)"]
    end

    subgraph External["Dịch vụ AI & Công cụ Ngoài"]
        LovableGW["Lovable AI Gateway / OpenAI Responses API"]
        OpenClaw["OpenClaw HTTP Gateway"]
        Clawboo["Clawboo (Hermes / Codex / Claude Code)"]
        MCPServers["MCP Servers (Microsoft Learn, Firecrawl, Custom HTTPS)"]
    end

    Client -->|Bearer Token| RPC
    RPC --> Registry
    Registry --> PayloadLite
    Registry --> SQLFuncs
    Registry --> AIRuntime
    PayloadLite --> AppDocs
    PayloadLite --> Storage
    AIRuntime --> LovableGW
    AIRuntime --> OpenClaw
    AIRuntime --> Clawboo
    AIRuntime --> MCPServers
```

### Trạng thái kiểm tra thực tế trên máy
- **Giải nén & Cài đặt**: Đã giải nén toàn bộ mã nguồn vào workspace `e:\2026\Project\workOS` và cài đặt thành công 560 packages qua `bun install`.
- **Unit & Integration Tests (`bun run test`)**: **24/24 test files (130/130 tests) PASS 100%**.
- **Production Build (`bun run build`)**: Build thành công cả Client bundle lẫn Nitro SSR Server (`.output/`).

---

## 2. Bản đồ Các Phân hệ Đã Hoàn thành (30/35 mục trong Roadmap)

| Phân hệ | Đường dẫn chính | File Server & UI chính | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Xác thực & Phân quyền** | `#/dang-nhap`, `#/admin/nhan-su` | [appAuth.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/appAuth.ts), [staff.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/staff.ts), [Team.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Team.tsx) | Hoàn tất (Tài khoản đầu tiên tự động là `admin`, phân quyền chi tiết theo 15 quyền `StaffPermission`, chống hạ quyền admin cuối cùng). |
| **Báo giá, Đơn hàng & Thanh toán Credit** | `#/app/bao-gia`, `#/app/don-hang`, `#/app/thanh-toan` | [commerce.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/commerce.ts), [payment.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/payment.ts), [0006_deposit_credit_and_closings.sql](file:///e:/2026/Project/workOS/drizzle/migrations/0006_deposit_credit_and_closings.sql) | Hoàn tất (Trừ credit đặt cọc và thanh toán cuối nguyên tử bằng `pg_advisory_xact_lock`, in biên lai xác nhận). |
| **Review Trực quan & Bàn giao Tệp** | `#/app/don-hang/:code/sua`, `#/admin/duyet`, `#/admin/viec` | [review.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/review.ts), [delivery.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/delivery.ts), [Revise.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/client/Revise.tsx), [OrderDelivery.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/components/OrderDelivery.tsx) | Hoàn tất (Ghim pin, khoanh vùng, chụp màn hình `html2canvas`, voice input, AI gợi ý sửa; tải tệp nháp/tệp gốc qua signed URL 5 phút). |
| **Kho Tài nguyên Số (Files, Coupons, Deals)** | `#/tai-nguyen`, `#/admin/kho-tai-nguyen` | [resources.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/resources.ts), [resourceAdmin.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/resourceAdmin.ts), [0005_atomic_resource_credit.sql](file:///e:/2026/Project/workOS/drizzle/migrations/0005_atomic_resource_credit.sql) | Hoàn tất (Mua bằng QR hoặc Credit nguyên tử, cấp mã coupon tự động, đếm lượt tải, tự động gợi ý coupon trong chat). |
| **Đội ngũ Agent, Runtime & Công cụ MCP** | `#/admin/agent`, `#/admin/trung-tam-agent`, `#/agent` | [modules.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/modules.ts), [workforce.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/workforce.ts), [workforce-tools.server.ts](file:///e:/2026/Project/workOS/src/workos/server/ai/workforce-tools.server.ts) | Hoàn tất (Hỗ trợ Lovable AI, OpenClaw, Clawboo; mã hóa khóa AES-256-GCM; kết nối MCP, cấp quyền `read`/`approval`, nạp `skill`). |
| **Bộ nhớ & Đào tạo Agent (GBrain model)** | `#/admin/trung-tam-agent` | [agentMemory.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/agentMemory.ts), [AgentMemoryPanel.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/components/AgentMemoryPanel.tsx) | Hoàn tất (Đề xuất bài học, AI rút bài học từ bản sửa, AI gộp bài học trùng/mâu thuẫn, cô lập theo từng khách hàng). |
| **Agent Bán hàng & Cổng Nhân viên Shop** | `#/app/agent`, `#/admin/agent-khach`, `#/nv`, `#/w/:customer`, `#/cua-hang` | [ModuleSales.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/ModuleSales.tsx), [ModuleWidget.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/ModuleWidget.tsx), [ModuleShopStaff.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/ModuleShopStaff.tsx), [billing.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/billing.ts) | Hoàn tất (Kho kiến thức, AI chấm thi thử 5 tiêu chí, Widget chat công khai lưu 7 ngày, chia lead tự động cho nhân viên shop, lập hóa đơn tháng). |
| **Cổng Đối tác (Marketplace)** | `#/doi-tac`, `#/admin/doi-tac` | [ModulePartners.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/ModulePartners.tsx), [partner-workflow.ts](file:///e:/2026/Project/workOS/src/workos/lib/partner-workflow.ts) | Hoàn tất (Đăng việc ẩn thông tin khách, ứng tuyển, giao việc chốt % chia sẻ, nộp bài v1/v2, duyệt QC và đối soát chi trả). |

---

## 3. Các Lỗi Logic & Điểm Nghẽn Phát Hiện Qua Audit Code

> [!WARNING]
> Dưới đây là các lỗi tiềm ẩn trong mã nguồn hiện tại mà bộ test hiện hữu chưa bắt được (do mock tầng RPC/SQL). Cần xử lý để dự án chạy thực tế không gặp lỗi.

### 3.1. Lỗi SQL `workos_compare_document` từ chối bảng `'sales-invoices'` (Lỗi 500 khi gạch nợ hóa đơn Shop)
- **Vị trí**: [src/workos/server/actions/billing.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/billing.ts#L56) và [drizzle/migrations/0004_supervised_workforce_dispatch.sql](file:///e:/2026/Project/workOS/drizzle/migrations/0004_supervised_workforce_dispatch.sql#L1).
- **Nguyên nhân**: Hàm `markSalesInvoicePaid` gọi `compareDocument('sales-invoices', invoice, ...)`, nhưng hàm SQL `public.workos_compare_document` chỉ cho phép 10 collection (`'partner-offers'`, `'agent-configs'`, `'runtime-configs'`, `'agent-runs'`, `'sales-workspaces'`, `'work-requests'`, `'agent-tool-grants'`, `'agent-skills'`, `'mcp-connections'`, `'tool-calls'`) — **thiếu `'sales-invoices'`**.
- **Cách khắc phục**: Bổ sung `'sales-invoices'` vào hàm `workos_compare_document` (hoặc cập nhật qua `payload.update` có kiểm tra trạng thái kèm migration/fallback an toàn).

### 3.2. Màn hình Báo giá (`QuoteDetail.tsx`) khóa tùy chọn trả cọc bằng Credit
- **Vị trí**: [src/workos/legacy/screens/client/QuoteDetail.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/client/QuoteDetail.tsx#L26-L38).
- **Nguyên nhân**: Phương thức `Credit` trên màn hình Báo giá vẫn đang gán cứng `ok: false` (*"đang hoàn thiện đối soát"*), dù server đã có hàm `payManagedDepositWithCredit` ([payment.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/payment.ts#L129)). Khách phải bấm chấp nhận bằng VietQR để sang màn `Payment.tsx` rồi mới thấy nút *"Trả bằng credit"*.
- **Cách khắc phục**: Cho phép chọn phương thức `Credit` ngay tại `QuoteDetail.tsx` khi `db.credit >= dep`, tự động gọi `acceptManagedQuote(q.code)` tiếp nối bằng `payManagedDepositWithCredit(result.orderCode)` và chuyển thẳng tới trang chi tiết đơn hàng.

### 3.3. Lệch dữ liệu giữa Legacy Store (`useStore`) và Module Server (`getModules`) ở một số màn Admin
- **Báo cáo (`Reports.tsx`) & Hồ sơ Khách hàng (`Customers.tsx`)**:
  - Trong [Reports.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Reports.tsx#L25-L27) và [Customers.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Customers.tsx#L78-L81), số liệu thống kê về **Agent bán hàng** (`db.sales`: tổng hội thoại, lead, MRR) đang đọc từ `useStore().db.sales` (luôn rỗng `[]` vì app khởi tạo từ `blankDB()`), thay vì đọc từ `getModules()` (`sales-workspaces` trên server).
  - Trong [Customers.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Customers.tsx#L67-L73), phần **Nhãn (`tags`)** và **Ghi chú nội bộ (`note`)** của khách hàng đang bị khóa chỉ đọc và chưa đồng bộ vào collection `users`.
- **Dọn dẹp các file màn hình cũ không còn được mount trong `App.tsx`**:
  - Các file prototype cũ (`screens/Provider.tsx`, `screens/AgentConsole.tsx`, `screens/ShopStaff.tsx`, `screens/Widget.tsx`, `screens/client/SalesAgent.tsx`, `screens/admin/AgentOps.tsx`, `screens/admin/AgentLive.tsx`, `screens/admin/Partners.tsx`, `screens/admin/SalesAgents.tsx`, `screens/admin/SalesAgentDetail.tsx`, `screens/admin/ActionQueue.tsx`, `screens/admin/PlanQueue.tsx`) đã được thay thế hoàn toàn bởi bộ `Module*` nhưng vẫn nằm trong thư mục `screens/`.

### 3.4. Thiếu cấu hình chạy độc lập (Self-hosted / Local Dev)
- File [.env](file:///e:/2026/Project/workOS/.env) hiện chỉ có `SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY`.
- Để chạy `bun run dev` và thực thi các RPC ở local hoặc deploy độc lập ngoài Lovable, hệ thống cần:
  1. `SUPABASE_SERVICE_ROLE_KEY` (bắt buộc cho `supabaseAdmin` trong [client.server.ts](file:///e:/2026/Project/workOS/src/integrations/supabase/client.server.ts)).
  2. `RUNTIME_CREDENTIAL_ENCRYPTION_KEY` (để mã hóa AES-256-GCM cho token của Runtime/MCP).
  3. Cấu hình AI Provider: Hiện tại [module-ai.server.ts](file:///e:/2026/Project/workOS/src/workos/server/ai/module-ai.server.ts) và [aiFeedback.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/aiFeedback.ts) gọi qua `https://ai.gateway.lovable.dev/v1` với `LOVABLE_API_KEY`. Có thể mở rộng để hỗ trợ song song `OPENAI_API_KEY` / `GEMINI_API_KEY` hoặc bất kỳ OpenAI-compatible endpoint nào khi tự host.

---

## 4. Lộ trình & Tiến độ Hoàn Tất Dự Án

### ✅ Giai đoạn 1: Sửa lỗi & Đồng bộ toàn diện logic (ĐÃ HOÀN THÀNH 100%)
1. **[ĐÃ XONG] Fix lỗi gạch nợ hóa đơn (`markSalesInvoicePaid`) và `sales-invoices`**:
   - Đã tạo migration [0007_allow_sales_invoices_compare.sql](file:///e:/2026/Project/workOS/drizzle/migrations/0007_allow_sales_invoices_compare.sql) và cập nhật [0004_supervised_workforce_dispatch.sql](file:///e:/2026/Project/workOS/drizzle/migrations/0004_supervised_workforce_dispatch.sql).
   - Hàm `workos_compare_document` hiện đã cho phép `'sales-invoices'` trong whitelist, ngăn ngừa triệt để lỗi HTTP 500 khi kế toán ghi nhận thanh toán hóa đơn shop.
2. **[ĐÃ XONG] Mở khóa thanh toán cọc bằng Credit ngay tại `QuoteDetail.tsx`**:
   - Đã cập nhật [QuoteDetail.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/client/QuoteDetail.tsx): Kiểm tra `db.credit >= dep`. Khi chọn Credit, gọi `acceptManagedQuote()` -> `payManagedDepositWithCredit()`, sau đó điều hướng ngay tới `/app/don-hang/${orderCode}`.
3. **[ĐÃ XONG] Đồng bộ dữ liệu `sales-workspaces` và cho phép Admin sửa Nhãn & Ghi chú khách hàng**:
   - Đã bổ sung 2 trường `tags` và `note` vào collection [users.ts](file:///e:/2026/Project/workOS/src/workos/server/collections/users.ts) và cập nhật [snapshot.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/snapshot.ts).
   - Đã tạo server action `updateManagedCustomer` trong [staff.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/staff.ts).
   - Đã cập nhật [Customers.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Customers.tsx): Thêm giao diện quản lý thẻ tag (thêm/xóa badge), textarea ghi chú nội bộ kèm nút lưu, và liên kết sales workspace thật từ `getModules()`.
   - Đã cập nhật [Reports.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/admin/Reports.tsx): Lấy dữ liệu thật từ `sales-workspaces` qua `getModules()`, tính đúng MRR, lead, tương tác.
4. **[ĐÃ XONG] Hoàn thiện tính năng hỏi-đáp thông tin đơn hàng (`input_required`)**:
   - Đã cập nhật `AskBox` trong [OrderDetail.tsx](file:///e:/2026/Project/workOS/src/workos/legacy/screens/client/OrderDetail.tsx): Cung cấp form gửi phản hồi trực tiếp cho agent, chuyển sang trạng thái `input_answered` và ghi nhận diễn biến.
5. **[ĐÃ XONG] Hỗ trợ cấu hình AI linh hoạt (Self-Hosted Fallback) & File mẫu `.env.example`**:
   - Đã cập nhật [module-ai.server.ts](file:///e:/2026/Project/workOS/src/workos/server/ai/module-ai.server.ts) và [aiFeedback.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/aiFeedback.ts) hỗ trợ `OPENAI_API_KEY`, `OPENAI_BASE_URL` / `AI_GATEWAY_URL`, `AI_MODEL` khi không có `LOVABLE_API_KEY`.
   - Đã tạo file [.env.example](file:///e:/2026/Project/workOS/.env.example) hướng dẫn cấu hình chi tiết cho việc tự host trên VPS/Docker/Supabase riêng.
6. **[ĐÃ XONG] Kiểm thử toàn diện & Biên dịch Production**:
   - **25/25 test files passed, 132/132 tests passed** (gồm test mới [staff-customer.test.ts](file:///e:/2026/Project/workOS/src/workos/server/actions/staff-customer.test.ts)).
   - **Vite + Nitro SSR Production Build thành công 100%** (Client và Server bundle tạo hoàn chỉnh).

---

### 🚀 Giai đoạn 2: Hướng dẫn Triển khai Tự Host (Self-Hosting Deployment)
1. **Khởi chạy CSDL**: Chạy các file SQL trong `drizzle/migrations/*.sql` lên CSDL PostgreSQL/Supabase tự host.
2. **Cấu hình môi trường**: Copy `.env.example` thành `.env` và điền `SUPABASE_SERVICE_ROLE_KEY`, `RUNTIME_CREDENTIAL_ENCRYPTION_KEY`, `OPENAI_API_KEY`.
3. **Chạy dịch vụ**: Chạy `bun run build && bun .output/server/index.mjs` (hoặc cấu hình Dockerfile / PM2 / Cloudflare).
4. **Tích hợp Webhook thực tế (Tùy chọn)**: Kết nối webhook tự động của SePay / payOS khi quét mã VietQR.
