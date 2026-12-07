import { permissionsFor, type StaffPermission, type StaffRole } from '../lib/staffPermissions'
import type { DB } from './store'

export type NavTab = { slug: string; label: string; permissions: StaffPermission[]; component: string; count?: number }
export type NavItem = { id: string; href: string; label: string; short: string; icon: string; group: string; permissions: StaffPermission[]; tabs: NavTab[]; count?: number; hot?: boolean }
export type NavDB = Pick<DB, 'session' | 'staff' | 'me' | 'sales'> & { hasResourceProducts?: boolean; hasSalesAgent?: boolean }
const tab = (slug: string, label: string, component: string, ...permissions: StaffPermission[]): NavTab => ({ slug, label, component, permissions })
// Bottom-tab labels on phones must fit one line (~70px), so long section names get a short form.
const SHORT: Record<string, string> = { 'dich-vu': 'Dịch vụ', agent: 'Studio AI' }
const item = (id: string, label: string, group: string, icon: string, tabs: NavTab[], permissions: StaffPermission[] = []): NavItem =>
  ({ id, label, short: SHORT[id] ?? label, group, icon, tabs, permissions, href: '#/admin' + (id ? '/' + id : '') })
const inbox: StaffPermission[] = ['conversations.manage', 'work.read', 'work.manage', 'approvals.manage', 'agents.manage', 'settings.manage']
export const ADMIN_NAV: NavItem[] = [
  item('', 'Tổng quan', 'Vận hành', 'grid', [], ['dashboard.view']),
  item('hop-thu', 'Cần xử lý', 'Vận hành', 'chat', [
    tab('viec-cho', 'Việc chờ', 'PendingWork', ...inbox),
    tab('hoi-thoai', 'Hội thoại', 'Inbox', 'conversations.manage'),
    tab('duyet', 'Kiểm tra chất lượng', 'Approvals', 'approvals.manage'),
  ]),
  item('viec', 'Sản xuất', 'Vận hành', 'box', [
    tab('bang-viec', 'Bảng việc', 'Jobs', 'work.read', 'work.manage', 'approvals.manage'),
    tab('pipeline-san-xuat', 'Pipeline sản xuất', 'ProductionPipeline', 'work.read'),
    tab('don-hang', 'Đơn & thanh toán', 'AdminOrders', 'orders.read'),
    tab('doi-tac', 'Đối tác', 'ModulePartners', 'partners.manage'),
    tab('mau-quy-trinh', 'Mẫu quy trình', 'Workflows', 'work.read', 'settings.manage'),
  ]),
  item('ban-hang', 'Bán hàng', 'Vận hành', 'file', [
    tab('pipeline-ban-hang', 'Pipeline bán hàng', 'SalesPipeline', 'work.read'),
    tab('bao-gia', 'Báo giá', 'AdminQuotes', 'work.read', 'approvals.manage'),
    tab('viec-qua-chat', 'Việc qua chat', 'WorkRequests', 'work.read', 'work.manage', 'approvals.manage'),
  ]),
  item('khach-hang', 'Khách hàng', 'Kinh doanh', 'user', [
    tab('danh-sach', 'Danh sách', 'Customers', 'customers.read'),
    tab('tro-ly-ban-hang', 'Trợ lý bán hàng của khách', 'ModuleSales', 'sales.manage'),
  ]),
  item('dich-vu', 'Dịch vụ & gói', 'Kinh doanh', 'spark', [
    tab('dich-vu', 'Dịch vụ', 'Services', 'services.manage'),
    tab('goi-sme', 'Gói SME', 'Services', 'services.manage'),
    tab('kho', 'Kho tài nguyên', 'ResourceProducts', 'services.manage'),
  ]),
  item('tang-truong', 'Tăng trưởng', 'Kinh doanh', 'pulse', [
    tab('tong-quan', 'Tổng quan', 'GrowthOverview', 'growth.manage'),
    tab('chuong-trinh', 'Chương trình & mã', 'GrowthPrograms', 'growth.manage'),
    tab('nhom-khach', 'Nhóm khách', 'GrowthSegments', 'growth.manage'),
    tab('bao-cao', 'Báo cáo', 'GrowthReports', 'growth.manage'),
  ]),
  item('tai-chinh', 'Tài chính', 'Kinh doanh', 'card', [
    tab('tong-quan', 'Tổng quan', 'Finance', 'finance.read'),
    tab('giao-dich', 'Giao dịch & đối soát', 'FinanceTransactions', 'finance.read'),
    tab('chi-phi-ai', 'Chi phí AI', 'FinanceCosts', 'finance.read'),
    tab('bao-cao', 'Báo cáo', 'Reports', 'reports.read'),
    tab('chat-luong', 'Chất lượng', 'QualityScorecard', 'reports.read'),
  ]),
  item('agent', 'Studio AI', 'Hệ thống', 'spark', [
    tab('agent', 'Trợ lý AI', 'ModuleAgents', 'agents.read'),
    tab('ket-noi', 'Runtime', 'ModuleAgentsRuntime', 'agents.read'),
    tab('kien-thuc', 'Kiến thức', 'KnowledgeLibrary', 'agents.read'),
    tab('chat-luong', 'Chất lượng AI', 'QualityAgents', 'agents.read'),
  ]),
  item('ket-noi', 'Kết nối', 'Hệ thống', 'clip', [
    tab('danh-muc', 'Danh mục', 'IntegrationsCatalog', 'integrations.manage'),
    tab('da-ket-noi', 'Đã kết nối', 'IntegrationsConnected', 'integrations.manage'),
    tab('quyen-agent', 'Quyền cho agent', 'IntegrationsAgents', 'integrations.manage'),
    tab('nhat-ky', 'Nhật ký', 'IntegrationsLog', 'integrations.manage'),
  ]),
  item('cai-dat', 'Cài đặt', 'Hệ thống', 'shield', [
    tab('doanh-nghiep', 'Studio', 'Settings', 'settings.manage'),
    tab('bao-gia', 'Báo giá & cọc', 'Settings', 'settings.manage'),
    tab('hoa-don', 'Hóa đơn', 'Settings', 'settings.manage'),
    tab('bao-mat', 'Bảo mật', 'Settings', 'settings.manage'),
    tab('phap-ly', 'Pháp lý', 'Settings', 'settings.manage'),
    tab('du-lieu', 'Dữ liệu', 'Settings', 'settings.manage'),
    tab('thanh-toan', 'Thanh toán', 'Settings', 'settings.manage'),
    tab('thong-bao', 'Thông báo', 'Settings', 'settings.manage'),
    tab('nhan-su', 'Nhân sự & phân quyền', 'Team', 'team.manage'),
    tab('ai-chi-phi', 'AI & chi phí', 'Settings', 'settings.manage'),
  ]),
]
export const CLIENT_NAV: NavItem[] = [
  item('', 'Tổng quan', 'Không gian làm việc', 'grid', []),
  item('dat-viec', 'Đặt việc', 'Không gian làm việc', 'box', []),
  item('don-hang', 'Đơn hàng', 'Không gian làm việc', 'file', [tab('don', 'Đơn', 'Orders'), tab('bao-gia', 'Báo giá', 'Quotes'), tab('viec-qua-chat', 'Việc qua chat', 'WorkRequests')]),
  item('chat', 'Trợ lý', 'Không gian làm việc', 'chat', []),
  item('thuong-hieu', 'Thương hiệu', 'Không gian làm việc', 'file', []),
  item('tai-khoan', 'Tài khoản', 'Không gian làm việc', 'user', [tab('ho-so', 'Hồ sơ', 'Account'), tab('goi-thang', 'Gói tháng', 'Plans'), tab('bao-mat', 'Bảo mật', 'PasswordPage')]),
].map(n => ({ ...n, href: n.href.replace('/admin', '/app') }))

const roleSections: Record<StaffRole, string[]> = {
  admin: ADMIN_NAV.map(n => n.id),
  // 'tang-truong' shows only when growth.manage was granted to the member (admins always have it).
  manager: ['', 'hop-thu', 'viec', 'ban-hang', 'khach-hang', 'tang-truong', 'tai-chinh', 'agent'],
  specialist: ['', 'hop-thu', 'viec', 'ban-hang', 'khach-hang'],
  finance: ['', 'tai-chinh', 'viec', 'khach-hang'],
}
export function canNav(db: NavDB, permissions: StaffPermission[]) {
  const member = db.staff.find(m => m.id === db.session.member)
  const granted = permissionsFor(member?.role ?? db.session.staff, member?.permissions)
  return !permissions.length || permissions.some(p => granted.includes(p))
}
export function menuFor(db: NavDB): NavItem[] {
  if (!db.session.admin) {
    const utilities = [
      ...(db.hasResourceProducts ? [item('tai-nguyen', 'Kho tài nguyên', 'Tiện ích', 'box', [])] : []),
      ...(db.hasSalesAgent || db.sales.some(s => s.customer === db.me) ? [item('agent', 'Trợ lý bán hàng cho shop', 'Tiện ích', 'spark', [])] : []),
    ].map(n => ({ ...n, href: n.href.replace('/admin', '/app') }))
    return [...CLIENT_NAV, ...utilities]
  }
  const role = db.staff.find(m => m.id === db.session.member)?.role ?? db.session.staff
  return ADMIN_NAV.filter(n => roleSections[role].includes(n.id) || n.id === 'viec' && canNav(db, ['settings.manage']) || n.id === 'cai-dat' && canNav(db, ['team.manage', 'settings.manage']) || n.id === 'hop-thu' && canNav(db, ['customers.read']) && canNav(db, ['settings.manage'])).map(n => {
    const tabs = n.tabs.filter(t => canNav(db, t.permissions) && (role !== 'finance' || n.id !== 'viec' || t.slug === 'don-hang'))
    const label = role === 'specialist' && !n.id ? 'Việc của tôi' : n.label
    return { ...n, label, short: role === 'specialist' && !n.id ? label : n.short, tabs }
  }).filter(n => n.tabs.length || (!ADMIN_NAV.find(a => a.id === n.id)?.tabs.length && canNav(db, n.permissions)))
}
export function mobileTabsFor(db: NavDB): NavItem[] {
  const role = db.staff.find(m => m.id === db.session.member)?.role ?? db.session.staff
  const ids = !db.session.admin ? ['', 'dat-viec', 'don-hang', 'chat'] : role === 'manager' ? ['', 'hop-thu', 'viec', 'agent'] : role === 'finance' ? ['', 'tai-chinh', 'viec'] : role === 'specialist' ? ['', 'hop-thu', 'viec'] : ['', 'hop-thu', 'viec', 'khach-hang']
  const menu = menuFor(db)
  return ids.flatMap(id => {
    const n = menu.find(n => n.id === id)
    return n ? [{ ...n, ...(db.session.admin && role === 'finance' && id === 'viec' ? { href: '#/admin/viec/don-hang', short: 'Đơn' } : {}) }] : []
  })
}
export function isTabSlug(section: string, slug: string) {
  return [...ADMIN_NAV, ...CLIENT_NAV].some(n => n.id === section && n.tabs.some(t => t.slug === slug))
}
export const ROUTE_PERMISSION = Object.fromEntries(ADMIN_NAV.map(n => [n.id, n.tabs.length ? n.tabs.flatMap(t => t.permissions) : n.permissions])) as Record<string, StaffPermission[]>
const SALES_TABS = ['pipeline-ban-hang', 'bao-gia', 'viec-qua-chat']
export function resolveAlias(parts: readonly string[]): string[] | null {
  const [portal, section, ...tail] = parts
  if (portal === 'app' && section === 'tai-khoan' && (!tail.length || tail[0] === 'ho-so')) return ['ho-so', 'ca-nhan']
  if (portal === 'app' && section === 'tai-khoan' && tail[0] === 'bao-mat') return ['ho-so', 'bao-mat']
  if (portal === 'admin' && section === 'dich-vu' && tail[0] === 'quy-trinh') return [portal, 'viec', 'mau-quy-trinh', ...tail.slice(1)]
  if (portal === 'admin' && section === 'cai-dat' && tail[0] === 'chung') return [portal, section, 'doanh-nghiep', ...tail.slice(1)]
  // Sales tabs moved out of the old "Quy trình & Pipeline" hub (#/admin/viec/*) into #/admin/ban-hang/*.
  if (portal === 'admin' && section === 'viec' && SALES_TABS.includes(tail[0])) return [portal, 'ban-hang', ...tail]
  // Old/printed links used #/admin/san-xuat/*; the production hub lives at #/admin/viec/*.
  if (portal === 'admin' && section === 'san-xuat') return [portal, 'viec', ...(tail[0] === 'viec' ? ['bang-viec', ...tail.slice(1)] : tail)]
  if (portal === 'app' && section === 'don-hang' && tail.length === 2 && ['sua', 'ban-nhap'].includes(tail[1])) return [portal, section, tail[0], 'duyet']
  const aliases: Record<string, string[]> = portal === 'admin' ? {
    duyet: ['hop-thu', 'duyet'], 'don-hang': ['viec', 'don-hang'], 'bao-gia': ['ban-hang', 'bao-gia'], 'doi-tac': ['viec', 'doi-tac'],
    'trung-tam-agent': ['agent', 'agent'], 'bao-cao': ['tai-chinh', 'bao-cao'],
    'kho-tai-nguyen': ['dich-vu', 'kho'], 'agent-khach': ['khach-hang', 'tro-ly-ban-hang'], 'nhan-su': ['cai-dat', 'nhan-su'],
  } : portal === 'app' ? { 'goi-dich-vu': ['dat-viec'], goi: ['tai-khoan', 'goi-thang'], 'viec-cua-toi': ['don-hang'], ...(!tail.length ? { 'bao-gia': ['don-hang', 'bao-gia'] } : {}) } : {}
  return aliases[section] ? [portal, ...aliases[section], ...tail] : null
}
export const routeHash = (parts: readonly string[]) => '#/' + parts.map(encodeURIComponent).join('/')
