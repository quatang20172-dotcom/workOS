// Kết nối hub: the catalog of what can be connected, status vocabulary, and secret masking.
// Pure module (browser-safe). Secret values never reach this file: the server passes only masked hints.

export type IntegrationGroup = 'ai' | 'storage' | 'notify' | 'payment' | 'invoice' | 'calendar' | 'developer'
export type IntegrationStatus = 'active' | 'error' | 'not_connected' | 'needs_action' | 'paused' | 'soon'
export type CatalogEntry = {
  id: string; group: IntegrationGroup; name: string; value: string
  /** What Long (the studio owner) must prepare outside WorkOS before this works. */
  setup: string[]
  /** Existing screen that owns configuration; the hub links there instead of duplicating it. */
  manageHref?: string; manageLabel?: string
  soon?: boolean
  reads?: string; writes?: string
}
export type HubCard = CatalogEntry & { status: IntegrationStatus; detail: string; instances: number }
export type HubConnection = {
  id: string; catalogId: string; name: string; label: string; kind: string
  status: IntegrationStatus; detail: string; secretHint: string | null; serverManaged: boolean
  lastCheckAt: string | null; lastError: string | null; latencyMs?: number | null
  canCheck: boolean; canDisconnect: boolean; manageHref?: string; scopes: string[]
}
export type HubEvent = { id: string; at: string; source: 'tool' | 'check' | 'file' | 'notify' | 'config'; integration: string; status: 'ok' | 'error' | 'pending' | 'info'; summary: string }
export type HubAgentRow = {
  id: string; name: string; runtime: string; runtimeKind: string; directTools: boolean; note: string
  grants: { connection: string; connectionName: string; tool: string; mode: 'read' | 'approval'; enabled: boolean }[]
}
export type IntegrationsHub = {
  cards: HubCard[]; connections: HubConnection[]; agents: HubAgentRow[]; events: HubEvent[]
  vault: { ready: boolean; message: string }; canManage: boolean; generatedAt: string
}

export const GROUPS: { id: IntegrationGroup; label: string; hint: string }[] = [
  { id: 'ai', label: 'AI & Agent', hint: 'Nơi agent chạy và công cụ agent được dùng.' },
  { id: 'storage', label: 'Tài liệu & Lưu trữ', hint: 'Lấy brief, tài liệu thương hiệu và kiến thức từ nơi bạn đang lưu.' },
  { id: 'notify', label: 'Thông báo', hint: 'Gửi tin cho khách và nhân sự.' },
  { id: 'payment', label: 'Thanh toán', hint: 'Nhận tiền và tự đối soát.' },
  { id: 'invoice', label: 'Hóa đơn', hint: 'Xuất hóa đơn điện tử cho khách doanh nghiệp.' },
  { id: 'calendar', label: 'Lịch', hint: 'Hạn giao, hạn duyệt trên lịch của bạn.' },
  { id: 'developer', label: 'Nhà phát triển', hint: 'API, webhook và MCP cho công cụ khác.' },
]

const SITE = 'https://workos-studio.onrender.com'
export const CATALOG: CatalogEntry[] = [
  // AI & Agent
  { id: 'agentrun', group: 'ai', name: 'AgentRun Cloud', value: 'Chạy agent trên đám mây; nhận tệp brief, thương hiệu, kiến thức đã duyệt và trả tệp kết quả về đơn dưới dạng bản nháp.', setup: ['API key AgentRun và ID agent (nhập ở Studio AI › Runtime).', 'Công cụ MCP trực tiếp trên AgentRun cần gói trả phí (nạp tối thiểu 20 USD) — hiện chưa bật.'], manageHref: '#/admin/agent/ket-noi', manageLabel: 'Mở Runtime', reads: 'Brief, tệp đính kèm, tệp thương hiệu, kiến thức đã duyệt của đơn.', writes: 'Tệp kết quả vào đơn ở dạng bản nháp nội bộ, không gửi khách.' },
  { id: 'lovable', group: 'ai', name: 'Mô hình trong ứng dụng', value: 'Agent chạy ngay trong Studio và dùng được các công cụ MCP đã cấp quyền.', setup: ['Không cần chuẩn bị thêm.'], manageHref: '#/admin/agent/ket-noi', manageLabel: 'Mở Runtime', reads: 'Brief, kiến thức đã duyệt, công cụ được cấp quyền.', writes: 'Kết quả văn bản chờ duyệt.' },
  { id: 'external-runtime', group: 'ai', name: 'OpenClaw / Clawboo', value: 'Gửi việc tới máy agent riêng của bạn qua HTTPS.', setup: ['Máy agent có địa chỉ HTTPS công khai và token truy cập.'], manageHref: '#/admin/agent/ket-noi', manageLabel: 'Mở Runtime' },
  { id: 'mcp', group: 'ai', name: 'Máy chủ MCP', value: 'Cho agent dùng công cụ bên ngoài; công cụ ghi dữ liệu phải xin duyệt từng lần.', setup: ['URL MCP HTTPS công khai và khóa (nếu máy chủ yêu cầu).'], manageHref: '#/admin/agent/agent', manageLabel: 'Mở công cụ agent', reads: 'Theo công cụ được cấp.', writes: 'Chỉ khi bạn duyệt từng lần gọi.' },
  { id: 'firecrawl', group: 'ai', name: 'Firecrawl', value: 'Tìm kiếm và đọc trang web công khai cho agent.', setup: ['Bật kết nối Firecrawl trong Lovable (FIRECRAWL_API_KEY trên máy chủ).'], manageHref: '#/admin/agent/agent', manageLabel: 'Cấp quyền cho agent', reads: 'Trang web công khai.', writes: 'Không ghi.' },
  // Storage & documents
  { id: 'documents', group: 'storage', name: 'Tài liệu PDF, DOCX, XLSX', value: 'Tải tài liệu thật vào Kiến thức; Studio tự trích văn bản để agent tra cứu.', setup: ['Không cần chuẩn bị thêm.'], manageHref: '#/admin/agent/kien-thuc', manageLabel: 'Mở Kiến thức', reads: 'Tệp bạn tải lên.', writes: 'Nguồn kiến thức chờ duyệt.' },
  { id: 'gdrive', group: 'storage', name: 'Google Drive', value: 'Chọn tệp Drive cho brief, thương hiệu, kiến thức và lưu bàn giao vào Drive.', setup: ['Dự án Google Cloud; bật Drive API và Picker API.', `OAuth client loại Web, redirect ${SITE}/api/oauth/google.`, 'API key cho Picker và màn hình đồng ý OAuth (quyền drive.file, không cần xác minh bảo mật).'], soon: true },
  { id: 'onedrive', group: 'storage', name: 'OneDrive / SharePoint', value: 'Chọn tệp OneDrive cho brief và tài liệu thương hiệu.', setup: ['Đăng ký ứng dụng Microsoft Entra (SPA redirect, tài khoản cá nhân và công ty).'], soon: true },
  { id: 'dropbox', group: 'storage', name: 'Dropbox', value: 'Chọn tệp Dropbox bằng Dropbox Chooser.', setup: ['Tạo Dropbox app, lấy app key.', `Đăng ký tên miền ${SITE.replace('https://', '')} cho Chooser.`], soon: true },
  // Notifications
  { id: 'resend', group: 'notify', name: 'Email (Resend)', value: 'Gửi email thông báo đơn, báo giá, duyệt cho khách.', setup: ['Tài khoản Resend và tên miền gửi đã xác minh.', 'Biến máy chủ: NOTIFICATION_EMAIL_PROVIDER=resend, RESEND_API_KEY, NOTIFICATION_EMAIL_FROM, APP_URL.'], manageHref: '#/admin/cai-dat/thong-bao', manageLabel: 'Mở Thông báo', reads: 'Không đọc.', writes: 'Email tới khách theo cài đặt thông báo.' },
  { id: 'zbs', group: 'notify', name: 'Zalo ZBS', value: 'Gửi tin mẫu Zalo cho khách khi có cập nhật đơn.', setup: ['Zalo OA đã xác minh và gói ZBS.', 'Biến máy chủ: ZBS_ACCESS_TOKEN, ZBS_OA_APPROVED=true; ID mẫu tin ở Cài đặt › Thông báo.'], manageHref: '#/admin/cai-dat/thong-bao', manageLabel: 'Mở Thông báo', writes: 'Tin mẫu Zalo tới số điện thoại của khách.' },
  { id: 'telegram', group: 'notify', name: 'Telegram', value: 'Báo nhân sự khi có việc mới, quá hạn duyệt, đã nhận tiền, agent lỗi.', setup: ['Tạo bot qua @BotFather, lấy token.', 'Thêm bot vào nhóm nhân sự và lấy chat id.'], soon: true },
  { id: 'slack', group: 'notify', name: 'Slack', value: 'Báo nhân sự vào một kênh Slack.', setup: ['Tạo Slack app, bật Incoming Webhook, lấy URL webhook của kênh.'], soon: true },
  // Payments
  { id: 'vietqr', group: 'payment', name: 'VietQR chuyển khoản', value: 'Mã QR chuyển khoản theo số tài khoản của Studio.', setup: ['Lưu ngân hàng, số tài khoản và chủ tài khoản thật ở Cài đặt › Thanh toán.'], manageHref: '#/admin/cai-dat/thanh-toan', manageLabel: 'Mở Thanh toán' },
  { id: 'payos', group: 'payment', name: 'payOS', value: 'Tự xác nhận chuyển khoản qua webhook payOS.', setup: ['Tài khoản payOS doanh nghiệp: Client ID, API key, Checksum key.', 'Biến máy chủ PAYOS_CHECKSUM_KEY.', `Đăng ký webhook ${SITE}/api/webhooks/payment.`], manageHref: '#/admin/cai-dat/thanh-toan', manageLabel: 'Mở Thanh toán', reads: 'Thông báo giao dịch từ payOS.', writes: 'Đánh dấu khoản thanh toán khớp mã đơn.' },
  { id: 'sepay', group: 'payment', name: 'SePay', value: 'Tự đối soát chuyển khoản ngân hàng qua SePay.', setup: ['Tài khoản SePay đã liên kết ngân hàng, API key.', 'Biến máy chủ SEPAY_API_KEY.', `Đăng ký webhook ${SITE}/api/webhooks/payment.`], manageHref: '#/admin/cai-dat/thanh-toan', manageLabel: 'Mở Thanh toán', reads: 'Giao dịch ngân hàng SePay gửi tới.', writes: 'Đánh dấu khoản thanh toán khớp mã đơn.' },
  // Invoices
  { id: 'invoice-queue', group: 'invoice', name: 'Hàng chờ xuất hóa đơn + CSV', value: 'Gom yêu cầu xuất hóa đơn của khách và xuất CSV cho kế toán.', setup: ['Không cần chuẩn bị bên ngoài; kế toán xác nhận thời điểm xuất.'], soon: true },
  { id: 'misa', group: 'invoice', name: 'MISA meInvoice', value: 'Phát hành hóa đơn điện tử tự động.', setup: ['Hợp đồng MISA meInvoice.', 'Xin app_id API từ MISA (có môi trường thử).'], soon: true },
  { id: 'viettel', group: 'invoice', name: 'Viettel S-Invoice', value: 'Phát hành hóa đơn điện tử qua webservice Viettel.', setup: ['Hợp đồng Viettel S-Invoice và tài khoản webservice.', 'Đăng ký IP tĩnh (máy chủ hiện tại cần proxy IP cố định).'], soon: true },
  // Calendar
  { id: 'ics', group: 'calendar', name: 'Lịch ICS', value: 'Đường dẫn lịch riêng (hạn giao, hạn duyệt, mốc) dùng được với Google, Outlook, Apple.', setup: ['Không cần chuẩn bị thêm.'], soon: true },
  { id: 'gcal', group: 'calendar', name: 'Google Calendar', value: 'Ghi hạn giao và lịch duyệt vào Google Calendar.', setup: ['OAuth Google có quyền lịch (cần Google xác minh ứng dụng).'], soon: true },
  // Developer
  { id: 'workos-mcp', group: 'developer', name: 'WorkOS MCP', value: 'Cho trợ lý vận hành đọc đơn, việc, khách qua /api/mcp; thao tác ghi cần xác nhận.', setup: ['Biến máy chủ WORKOS_MCP_TOKEN.'], reads: 'Đơn, việc, khách, agent, lượt chạy, sức khỏe hệ thống.', writes: 'Hai thao tác ghi, luôn cần xác nhận.' },
  { id: 'api-keys', group: 'developer', name: 'API key', value: 'Khóa API theo phạm vi cho công cụ của bạn hoặc của khách.', setup: ['Không cần chuẩn bị bên ngoài.'], soon: true },
  { id: 'webhooks', group: 'developer', name: 'Webhook', value: 'Gửi sự kiện đơn mới, báo giá được nhận, cần duyệt, bàn giao, đã thanh toán (ký HMAC).', setup: ['URL nhận webhook của bạn (Zapier, Make hoặc máy chủ riêng).'], soon: true },
]

export const STATUS_LABEL: Record<IntegrationStatus, string> = {
  active: 'Đang hoạt động', error: 'Lỗi', not_connected: 'Chưa kết nối', needs_action: 'Cần thao tác của bạn', paused: 'Tạm dừng', soon: 'Sắp có',
}
export const STATUS_TONE: Record<IntegrationStatus, 'ok' | 'danger' | 'neutral' | 'warn' | 'info'> = {
  active: 'ok', error: 'danger', not_connected: 'neutral', needs_action: 'warn', paused: 'warn', soon: 'info',
}

/**
 * Masked hint for a stored secret: never more than the last 4 characters, and nothing at all for short values,
 * so the hint identifies which key is stored without letting anyone reconstruct it.
 */
export function maskSecret(value: string | null | undefined): string {
  const v = (value ?? '').trim()
  if (!v) return ''
  if (v.length < 12) return '••••'
  return `••••${v.slice(-4)}`
}

const MASK = '[đã ẩn]'
/** Removes anything that looks like a credential from text before it is stored in a log or shown in the UI. */
export function redactSecrets(text: string, known: string[] = []): string {
  let out = String(text ?? '')
  for (const k of known) if (k && k.length >= 4) out = out.split(k).join(MASK)
  out = out
    .replace(/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, `$1 ${MASK}`)
    .replace(/([?&](?:key|token|secret|signature|sig|apikey|api_key|access_token)=)[^&\s]+/gi, `$1${MASK}`)
    .replace(/\b(api[-_]?key|password|secret|token|x-api-key)(\s*[:=]\s*)("?)(?!\[đã)[^\s",}&]+/gi, `$1$2$3${MASK}`)
    .replace(/\b(?:sk|pk|rk|ak|key|tok|token|secret|re|xox[abpr])[-_][A-Za-z0-9._-]{8,}/gi, MASK)
    .replace(/\b[a-f0-9]{32,}\b/gi, MASK)
    .replace(/\b[A-Za-z0-9+/_]{32,}={0,2}/g, MASK)
  return out.slice(0, 500)
}

/** Card status from its live instances: any error wins, then paused, then active; catalog-only items are soon. */
export function cardStatus(entry: CatalogEntry, instances: Pick<HubConnection, 'status'>[]): IntegrationStatus {
  if (entry.soon) return 'soon'
  if (!instances.length) return 'not_connected'
  const s = instances.map(i => i.status)
  if (s.includes('error')) return 'error'
  if (s.includes('needs_action')) return 'needs_action'
  if (s.includes('active')) return 'active'
  if (s.includes('paused')) return 'paused'
  return 'not_connected'
}

export function buildCards(connections: HubConnection[], builtin: Record<string, { status: IntegrationStatus; detail: string }> = {}): HubCard[] {
  return CATALOG.map(entry => {
    const mine = connections.filter(c => c.catalogId === entry.id)
    const fixed = builtin[entry.id]
    const status = fixed?.status ?? cardStatus(entry, mine)
    const detail = fixed?.detail ?? (entry.soon ? 'Chưa xây dựng — xem phần chuẩn bị.' : mine.length ? mine.map(m => m.detail).filter(Boolean)[0] ?? '' : 'Chưa có kết nối.')
    return { ...entry, status, detail, instances: mine.length }
  })
}

const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()
export function filterCards(cards: HubCard[], query: string, status: '' | IntegrationStatus = '') {
  const q = fold(query.trim())
  return cards.filter(c => (!status || c.status === status) && (!q || fold(`${c.name} ${c.value} ${c.setup.join(' ')}`).includes(q)))
}
