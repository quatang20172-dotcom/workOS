import ProfileMenu from './components/ProfileMenu'
import { Toaster } from 'sonner'
import { SettingsLayout } from './components/SettingsLayout'
import { MobileMoreSheet } from './components/MobileMoreSheet'
import { PasswordBoundary, PasswordPage } from './components/PasswordSecurity'
import { ADMIN_NAV, CLIENT_NAV, canNav, menuFor, mobileTabsFor, routeHash, ROUTE_PERMISSION, type NavItem as NavMenuItem, type NavTab } from './nav'
import { findService } from './lib/catalog'
import { routeJobTab } from './lib/job-detail'
import { getResourceStorefront } from '@/workos/actions/resources'
import { getModules } from '@/workos/actions/modules'
import PendingWork, { usePendingWork } from './components/PendingWork'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { hashParam, navigate, useRoute } from './router'
import { canStaff, StoreProvider, useMine, useStore } from './store'
import { ROLE_LABELS } from '@/workos/lib/staffPermissions'
import { Btn, Page, HubPage, CountBadge, Icon, when } from './ui'
import Landing from './screens/Landing'
import { adminSeenAt, deriveAdminNotifs, markAdminNotifsRead, ADMIN_NOTIFICATION_HINT, notificationBellLabel } from './lib/admin-notifs'
import { attentionCounts } from './lib/attention'
import { quoteSearchText, quoteStatusLabel } from './lib/quote-status'
import ResetPassword, { isPasswordRecoveryUrl } from './screens/ResetPassword'
import { installChunkReloadHandler, loadChunk } from './lib/chunk-reload'

installChunkReloadHandler()

const Legal = lazy(() => loadChunk(() => import('./screens/Legal')))
const Login = lazy(() => loadChunk(() => import('./screens/Login')))
const Pipeline = lazy(() => loadChunk(() => import('./screens/admin/Pipeline')))
const Workflows = lazy(() => loadChunk(() => import('./screens/admin/Workflows')))
const Profile = lazy(() => loadChunk(() => import('./screens/Profile')))
const PublicReview = lazy(() => loadChunk(() => import('./screens/PublicReview')))
const OrderAcceptancePrint = lazy(() => loadChunk(() => import('./screens/OrderAcceptancePrint')))
const VerifyOrderAcceptance = lazy(() => loadChunk(() => import('./screens/VerifyOrderAcceptance')))
const NewWork = lazy(() => loadChunk(() => import('./screens/client/NewWork')))
const BrandKits = lazy(() => loadChunk(() => import('./screens/client/BrandKits')))
const ModuleShopStaff = lazy(() => loadChunk(() => import('./screens/ModuleShopStaff')))
const ModuleAgentConsole = lazy(() => loadChunk(() => import('./screens/ModuleAgentConsole')))
const ShopInvoices = lazy(() => loadChunk(() => import('./screens/ShopInvoices')))
const Dashboard = lazy(() => loadChunk(() => import('./screens/client/Dashboard')))
const Chat = lazy(() => loadChunk(() => import('./screens/client/Chat')))
const Quotes = lazy(() => loadChunk(() => import('./screens/client/Quotes')))
const QuoteDetail = lazy(() => loadChunk(() => import('./screens/client/QuoteDetail')))
const Payment = lazy(() => loadChunk(() => import('./screens/client/Payment')))
const Orders = lazy(() => loadChunk(() => import('./screens/client/Orders')))
const OrderDetail = lazy(() => loadChunk(() => import('./screens/client/OrderDetail')))
const AdminDashboard = lazy(() => loadChunk(() => import('./screens/admin/AdminDashboard')))
const Approvals = lazy(() => loadChunk(() => import('./screens/admin/Approvals')))
const Jobs = lazy(() => loadChunk(() => import('./screens/admin/Jobs')))
const JobDetail = lazy(() => loadChunk(() => import('./screens/admin/JobDetail')))
const Inbox = lazy(() => loadChunk(() => import('./screens/admin/Inbox')))
const AdminOrders = lazy(() => loadChunk(() => import('./screens/admin/AdminOrders')))
const AdminQuotes = lazy(() => loadChunk(() => import('./screens/admin/AdminQuotes')))
const Customers = lazy(() => loadChunk(() => import('./screens/admin/Customers')))
const Finance = lazy(() => loadChunk(() => import('./screens/admin/Finance')))
const Services = lazy(() => loadChunk(() => import('./screens/admin/Services')))
const ResourceProducts = lazy(() => loadChunk(() => import('./screens/admin/ResourceProducts')))
const Settings = lazy(() => loadChunk(() => import('./screens/admin/Settings')))
const Onboarding = lazy(() => loadChunk(() => import('./screens/client/Onboarding')))
const Plans = lazy(() => loadChunk(() => import('./screens/client/Plans')))
const Account = lazy(() => loadChunk(() => import('./screens/client/Account')))
const SpecialistHome = lazy(() => loadChunk(() => import('./screens/admin/SpecialistHome')))
const Team = lazy(() => loadChunk(() => import('./screens/admin/Team')))
const Reports = lazy(() => loadChunk(() => import('./screens/admin/Reports')))
const QualityScorecard = lazy(() => loadChunk(() => import('./screens/admin/QualityScorecard')))
const Growth = lazy(() => loadChunk(() => import('./screens/admin/Growth')))
const Integrations = lazy(() => loadChunk(() => import('./screens/admin/Integrations')))
const Resources = lazy(() => loadChunk(() => import('./screens/Resources')))
const ModuleAgents = lazy(() => loadChunk(() => import('./screens/admin/ModuleAgents')))
const ModuleSales = lazy(() => loadChunk(() => import('./screens/ModuleSales')))
const ModulePartners = lazy(() => loadChunk(() => import('./screens/ModulePartners')))
const ModuleWidget = lazy(() => loadChunk(() => import('./screens/ModuleWidget')))
const KnowledgeLibrary = lazy(() => loadChunk(() => import('./components/KnowledgeLibrary')).then(module => ({ default: module.KnowledgeLibrary })))
const WorkRequests = lazy(() => loadChunk(() => import('./components/WorkRequests')).then(module => ({ default: module.WorkRequests })))

function ScreenFallback() {
  return <div role="status" className="grid gap-3 p-6 text-sm text-ink-3">
    Đang tải…
    <div aria-hidden="true" className="h-16 w-full rounded-r bg-line motion-safe:animate-pulse" />
  </div>
}

const staffOf = (db: { staff: { id: string; name: string; role: keyof typeof ROLE_LABELS }[]; session: { member?: string; staff: keyof typeof ROLE_LABELS } }) => {
  const m = db.staff.find((x) => x.id === db.session.member) ?? db.staff.find((x) => x.role === db.session.staff)
  const role = m?.role ?? db.session.staff
  return { name: m?.name ?? 'Studio', role: ROLE_LABELS[role], initials: (m?.name ?? 'ST').slice(0, 2).toUpperCase() }
}

export default function App() {
  return <StoreProvider><PasswordBoundary><Router /><Toaster position="top-right" richColors /></PasswordBoundary></StoreProvider>
}

function NoAccess() {
  return <div className="p-10 grid gap-2 justify-items-start"><h1 className="text-xl">Bạn chưa được cấp quyền</h1><p className="text-[13px] text-ink-3">Liên hệ admin để được bổ sung quyền cho chức năng này.</p></div>
}


function NotFound({ admin = false }: { admin?: boolean }) {
  return <div className="p-10 grid gap-2 justify-items-start"><h1 className="text-xl">Không tìm thấy trang</h1><a href={admin ? '#/admin' : '#/app'} className="text-accent text-[13px] font-medium">Về tổng quan</a></div>
}

// Hash routes that render the public landing page (anchors such as #/bang-gia scroll inside it).
const PUBLIC_LANDING_ROUTES = new Set(['', 'trang-chu', 'bang-gia', 'dich-vu', 'mau', 'quy-trinh', 'cau-hoi', 'faq', 'lien-he', 'mau-san-pham', 'duyet-boi-nguoi'])

function PublicNotFound() {
  return <main className="min-h-dvh grid place-items-center p-6"><div className="grid gap-3 justify-items-center text-center max-w-sm"><p className="font-mono text-xs text-ink-3">404</p><h1 className="text-xl">Không tìm thấy trang</h1><p className="text-sm text-ink-3">Đường dẫn có thể đã thay đổi hoặc gõ chưa đúng.</p><div className="flex flex-wrap gap-2 justify-center"><a href="#/" className="inline-flex min-h-11 items-center rounded-r bg-accent px-4 text-sm font-medium text-white">Về trang chủ</a><a href="#/dang-nhap" className="inline-flex min-h-11 items-center rounded-r border border-line px-4 text-sm">Đăng nhập</a></div></div></main>
}

export function Router() {
  return <Suspense fallback={<ScreenFallback />}><RouteContent /></Suspense>
}

// Routes that answer "not signed in" with a sign-in form; they wait for the first session check.
const SESSION_ROUTES = new Set(['admin', 'app', 'ho-so', 'nv', 'doi-tac', 'agent', 'cua-hang'])

function SessionCheck({ error, retry, admin }: { error: string; retry: () => void; admin: boolean }) {
  if (!error) return <p role="status" className="p-6 text-sm text-ink-3">Đang kiểm tra phiên đăng nhập…</p>
  return <div className="p-6 grid gap-3 justify-items-start"><p role="alert">Chưa kiểm tra được phiên đăng nhập. Máy chủ có thể đang khởi động lại, bạn bấm Thử lại sau giây lát.</p>
    <div className="flex flex-wrap gap-2"><Btn kind="primary" onClick={retry}>Thử lại</Btn><a href={admin ? '#/admin/dang-nhap' : '#/dang-nhap'} className="inline-flex min-h-10 items-center px-3 text-sm text-accent">Đăng nhập lại</a></div></div>
}

function RouteContent() {
  const r = useRoute()
  const { db, appChecked, appLoading, appLoadError, syncApp } = useStore()
  useEffect(() => { document.documentElement.lang = 'vi' }, [])
  useEffect(() => {
    const section = menuFor(db).find(n => n.id === r[1])
    if (r.length === 2 && section?.tabs.length && ((r[0] === 'admin' && db.session.admin) || (r[0] === 'app' && !db.session.admin && db.session.client.loggedIn))) {
      location.replace(routeHash([r[0], r[1], section.tabs[0].slug]))
    }
  }, [r, db.session, db.staff])
  useEffect(() => {
    if (r[0] === 'app' && db.session.admin) navigate('/admin')
    if (db.session.provider && ['app', 'admin'].includes(r[0])) navigate('/doi-tac')
  }, [r, db.session.admin])
  if (appChecked === false && SESSION_ROUTES.has(r[0]) && r[1] !== 'dang-nhap') {
    return <SessionCheck error={appLoading ? '' : appLoadError} retry={() => { void syncApp().catch(() => undefined) }} admin={r[0] === 'admin'} />
  }
  if (r[0] === 'ho-so') {
    const targetId = r[1] === 'nhan-su' ? r[2] : undefined
    const content = <Profile key={targetId ?? 'self'} targetId={targetId} section={targetId ? r[3] : r[1]} />
    if (db.session.admin || db.session.client.loggedIn && !db.session.provider && !db.session.agent) return <Shell admin={db.session.admin} active="ho-so">{content}</Shell>
    return <><header className="flex items-center justify-between gap-3 p-3 border-b border-line"><a href={db.session.provider ? '#/doi-tac' : db.session.agent ? '#/agent' : '#/nv'}>← Quay lại</a><ProfileMenu /></header>{content}</>
  }
  if (r[0] === 'xac-minh-nghiem-thu') return <VerifyOrderAcceptance key={r[1] ?? ''} hash={r[1] ?? ''} />
  if (r[0] === 'bien-ban-nghiem-thu' && r[2] && r[3]) return <OrderAcceptancePrint key={r.join('/')} code={r[2]} roundId={r[3]} staff={r[1] === 'studio'} />
  if (r[0] === 'duyet' && r[1]) return <PublicReview key={r[1]} token={r[1]} />
  if (r[0] === 'dat-lai-mat-khau' || isPasswordRecoveryUrl()) return <ResetPassword />
  if (r[0] === 'doi-mat-khau') return <PasswordPage />
  if (r[0] === 'dang-ky') return <Login key="register" initialMode="register" />
  if (r[0] === 'dang-nhap') return <Login key={r[1] ?? 'login'} initialMode={r[1] === 'dat-viec' ? 'register' : 'login'} orderIntent={r[1] === 'dat-viec'} />
  if (r[0] === 'tai-nguyen') return <Resources selectedSlug={r[1]} />
  if (r[0] === 'dieu-khoan') return <Legal kind="terms" />
  if (r[0] === 'hoan-tien') return <Legal kind="refund" />
  if (r[0] === 'bao-mat' || r[0] === 'quyen-rieng-tu') return <Legal kind="privacy" />
  if (r[0] === 'nv') return db.session.client.loggedIn || db.session.admin || db.session.provider || db.session.agent ? <ModuleShopStaff /> : <Login portal="shop-staff" />
  if (r[0] === 'w' && r[1]) return <ModuleWidget customer={r[1]} />
  if (r[0] === 'doi-tac') return db.session.provider ? <ModulePartners partner section={r[1] ?? ''} selected={r[1] === 'viec' ? r[2] : undefined} /> : <Login portal="partner" />
  if (r[0] === 'agent') return r[1] !== 'dang-nhap' && (db.session.agent || db.session.admin && canStaff(db, 'agents.read')) ? <ModuleAgentConsole id={r[1]} /> : <Login portal="agent" />
  if (r[0] === 'cua-hang') return r[1] !== 'dang-nhap' && db.session.client.loggedIn && !db.session.agent ? <ShopInvoices /> : <Login portal="shop" />
  if (r[0] !== 'app' && r[0] !== 'admin') return r[0] && !r[0].includes('=') && !PUBLIC_LANDING_ROUTES.has(r[0]) ? <PublicNotFound /> : <Landing />

  if (r[0] === 'admin') {
    if (r[1] === 'dang-nhap' || !db.session.admin) return <Login admin />
    const [, a, id] = r
    if (a === 'tro-ly') return <Shell admin active="agent">{canStaff(db, 'agents.read') ? <ModuleAgents selectedAgent={id} /> : <NoAccess />}</Shell>
    const definition = ADMIN_NAV.find(n => n.id === (a ?? ''))
    const menu = menuFor(db)
    const section = menu.find(n => n.id === (a ?? ''))
    if (definition && (!section || !canNav(db, ROUTE_PERMISSION[a ?? '']))) return <Shell admin active={a ?? ''}><NoAccess /></Shell>
    if (!definition) return <Shell admin active={a ?? ''}><NotFound key={r.join('/')} admin /></Shell>
    if (!a) return <Shell admin active="">{db.session.staff === 'specialist' ? <SpecialistHome /> : <AdminDashboard />}</Shell>
    if (a === 'viec' && id && !definition.tabs.some(t => t.slug === id)) {
      const allowed = canStaff(db, 'work.read') || canStaff(db, 'work.manage') || canStaff(db, 'approvals.manage') || canStaff(db, 'orders.read')
      const order = db.orders.find(o => o.code === id)
      const crumbs = order ? [{ label: definition.label, href: '#/admin/viec' }, { label: 'Bảng việc', href: '#/admin/viec/bang-viec' }, { label: order.code }] : undefined
      return <Shell admin active={a} crumbs={allowed ? crumbs : undefined}>{!allowed ? <NoAccess /> : order ? <JobDetail key={order.code} o={order} tab={routeJobTab(r[3], location.hash)} /> : appLoading ? <ScreenFallback /> : <NotFound key={r.join('/')} admin />}</Shell>
    }
    const explicit = definition.tabs.find(t => t.slug === id)
    // Non-tab identifiers retain the legacy detail route semantics.
    const detailTab = a === 'hop-thu' ? 'hoi-thoai' : a === 'viec' ? 'bang-viec' : a === 'khach-hang' ? 'danh-sach' : null
    const selectedTab = explicit ?? (id && detailTab ? definition.tabs.find(t => t.slug === detailTab) : section?.tabs[0])
    const tabs = section?.tabs ?? []
    if (!selectedTab || !tabs.some(t => t.slug === selectedTab.slug)) return <Shell admin active={a}><NoAccess /></Shell>
    const selected = explicit ? r[3] : id
    const key = selectedTab.component
    const content = key === 'PendingWork' ? <PendingWork />
      : key === 'Inbox' ? <Inbox selected={selected} selectedWork={explicit ? r[4] : r[3]} />
      : key === 'Approvals' ? <Approvals selected={selected} />
      : key === 'SalesPipeline' ? <Pipeline key="sales" />
      : key === 'ProductionPipeline' ? <Pipeline key="production" production />
      : key === 'Jobs' ? <Jobs mine={db.session.staff === 'specialist'} />
      : key === 'WorkRequests' ? <WorkRequests staff selectedId={selected} />
      : key === 'AdminOrders' ? <AdminOrders />
      : key === 'AdminQuotes' ? <AdminQuotes selected={selected} />
      : key === 'ModulePartners' ? <ModulePartners selected={selected === 'viec' ? r[4] : selected} />
      : key === 'Customers' ? <Customers selected={selected} tab={explicit ? r[4] : r[3]} />
      : key === 'ModuleSales' ? <ModuleSales staff customer={selected} />
      : key === 'Workflows' ? <Workflows />
      : key === 'Services' ? <Services packages={selectedTab.slug === 'goi-sme'} selected={selected} tab={r[4]} />
      : key === 'ResourceProducts' ? <ResourceProducts />
      : key === 'Finance' ? <Finance key="overview" />
      : key === 'FinanceTransactions' ? <Finance key="transactions" view="transactions" />
      : key === 'FinanceCosts' ? <Finance key="costs" view="costs" />
      : key === 'Reports' ? <Reports />
      : key === 'QualityScorecard' ? <QualityScorecard key="quality" focus={hashParam('xem') === 'chuyen-vien' ? 'people' : 'agents'} />
      : key === 'GrowthOverview' ? <Growth key="growth-overview" view="overview" />
      : key === 'GrowthPrograms' ? <Growth key="growth-programs" view="programs" />
      : key === 'GrowthSegments' ? <Growth key="growth-segments" view="segments" />
      : key === 'GrowthReports' ? <Growth key="growth-reports" view="reports" />
      : key === 'IntegrationsCatalog' ? <Integrations key="int-catalog" view="catalog" />
      : key === 'IntegrationsConnected' ? <Integrations key="int-connected" view="connected" />
      : key === 'IntegrationsAgents' ? <Integrations key="int-agents" view="agents" />
      : key === 'IntegrationsLog' ? <Integrations key="int-log" view="log" />
      : key === 'QualityAgents' ? <QualityScorecard key="quality-ai" focus="agents" switchable={false} />
      : key === 'ModuleAgents' ? <ModuleAgents selectedCall={selected} />
      : key === 'ModuleAgentsRuntime' ? <ModuleAgents runtime />
      : key === 'KnowledgeLibrary' ? <Page max={1280}><KnowledgeLibrary /></Page>
      : key === 'Settings' ? <Settings section={selectedTab.slug} /> : key === 'Team' ? <Team /> : <NotFound />
    const detailLabel = !selected ? '' : a === 'khach-hang' ? db.customers.find(c => c.id === selected)?.name || 'Khách hàng'
      : a === 'hop-thu' ? (() => { const t = db.threads.find(x => x.id === selected); return t ? db.customers.find(c => c.id === t.customer)?.name || 'Hội thoại' : selected })()
      : /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(selected) ? 'Chi tiết' : selected
    const crumbs = detailLabel && a !== 'cai-dat' && a !== 'hop-thu' && selected !== 'viec' ? [{ label: definition.label, href: '#/admin/' + a }, { label: selectedTab.label, href: `#/admin/${a}/${selectedTab.slug}` }, { label: detailLabel }] : undefined
    return <Shell admin active={a} crumbs={crumbs}>{a === 'hop-thu'
      ? <AttentionHub tabs={tabs} value={selectedTab.slug}>{content}</AttentionHub>
      : a === 'cai-dat' ? <SettingsLayout tabs={tabs} value={selectedTab.slug}>{content}</SettingsLayout>
      : <HubPage title={definition.label} base={'#/admin/' + a} tabs={tabs} value={selectedTab.slug}>{content}</HubPage>}</Shell>
  }
  if (db.session.admin) return null
  if (db.session.agent) return <ModuleAgentConsole />
  if (!db.session.client.loggedIn) return <Login />
  const [, a, id, tab] = r
  if (!db.session.client.onboarded || a === 'bat-dau') return <Shell active="">{<Onboarding orderIntent={a === 'dat-viec' || a === 'bat-dau' && id === 'dat-viec'} />}</Shell>
  const v = !a ? <Dashboard />
    : a === 'chat' ? <Chat request={id} />
    : a === 'bao-gia' ? (id ? <QuoteDetail code={id} /> : <Quotes />)
    : a === 'thanh-toan' && id ? <Payment id={id} />
    : a === 'don-hang' ? (!id || id === 'don' || id === 'bao-gia' || id === 'viec-qua-chat' ? <HubPage title="Đơn hàng" base="#/app/don-hang" tabs={orderHubTabs(db)} value={id ?? 'don'}>{id === 'bao-gia' ? <Quotes /> : id === 'viec-qua-chat' ? <WorkRequests selectedId={tab} /> : <Orders />}</HubPage> : <OrderDetail code={id} tab={tab} />)
    : a === 'agent' ? <ModuleSales />
    : a === 'dat-viec' ? <NewWork key={id ?? ''} code={id} />
    : a === 'goi' ? <Plans />
    : a === 'tai-nguyen' ? <Resources embedded selectedSlug={id} />
    : a === 'thuong-hieu' ? <><BrandKits /><div className="px-4 pb-6"><a className="text-sm underline" href="#/app/kien-thuc">Kiến thức thương hiệu cho trợ lý AI →</a></div></>
    : a === 'kien-thuc' ? <Page><KnowledgeLibrary portal /></Page>
    : a === 'tai-khoan' ? <HubPage title="Tài khoản" base="#/app/tai-khoan" tabs={CLIENT_NAV.find(n => n.id === 'tai-khoan')!.tabs} value={id ?? 'ho-so'}>{!id || id === 'ho-so' ? <Account /> : id === 'goi-thang' ? <Plans /> : id === 'bao-mat' ? <PasswordPage /> : <NotFound />}</HubPage>
    : <NotFound />
  const crumbs = a === 'don-hang' && id && !['don', 'bao-gia', 'viec-qua-chat'].includes(id) ? [{ label: 'Đơn hàng', href: '#/app/don-hang' }, { label: 'Đơn', href: '#/app/don-hang/don' }, { label: id }]
    : a === 'bao-gia' && id ? [{ label: 'Đơn hàng', href: '#/app/don-hang' }, { label: 'Báo giá', href: '#/app/don-hang/bao-gia' }, { label: id }] : undefined
  return <Shell active={a ?? ''} crumbs={crumbs}>{v}</Shell>
}


/** Customer "Đơn hàng" counts, shared by the sidebar badge and the hub tabs so both always show the same numbers. */
export function customerOrderCounts(db: { me: string; orders: { customer: string; job: string; status: string }[]; quotes: { customer: string; status: string }[] }) {
  const orders = db.orders.filter(o => o.customer === db.me).filter(o => o.job === 'client_review' || o.status === 'awaiting_deposit' || o.status === 'awaiting_final').length
  const quotes = db.quotes.filter(q => q.customer === db.me && q.status === 'sent').length
  return { orders, quotes, total: orders + quotes }
}
function orderHubTabs(db: Parameters<typeof customerOrderCounts>[0]) {
  const counts = customerOrderCounts(db)
  return CLIENT_NAV.find(n => n.id === 'don-hang')!.tabs.map(tab => ({ ...tab, count: tab.slug === 'don' ? counts.orders : tab.slug === 'bao-gia' ? counts.quotes : undefined }))
}

function AttentionHub({ tabs, value, children }: { tabs: NavTab[]; value: string; children: ReactNode }) {
  const { db } = useStore()
  const { data } = usePendingWork()
  const attention = attentionCounts(db, data)
  const counts: Record<string, number | undefined> = { 'viec-cho': attention.pending ?? undefined, 'hoi-thoai': attention.unread, duyet: attention.qc }
  return <HubPage title="Cần xử lý" base="#/admin/hop-thu" tabs={tabs.map(tab => ({ ...tab, count: counts[tab.slug] }))} value={value}>{children}</HubPage>
}

type NavItem = { id: string; href: string; label: string; short: string; icon: string; group?: string; tabs?: NavTab[]; count?: number; hot?: boolean }
export type Crumb = { label: string; href?: string }

const COLLAPSE_KEY = 'workos:sidebar-collapsed'
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false } }

/** Hub tab that a route shows: the explicit tab slug, or the hub's detail tab for an id route (#/admin/viec/AIS-1 → Bảng việc). */
function currentTab(section: { id: string; tabs?: NavTab[] } | undefined, slug?: string) {
  if (!section?.tabs?.length) return undefined
  if (slug && section.tabs.some(t => t.slug === slug)) return slug
  const detail: Record<string, string> = { 'hop-thu': 'hoi-thoai', viec: 'bang-viec', 'khach-hang': 'danh-sach' }
  return slug ? detail[section.id] : section.tabs[0].slug
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null
  return <nav aria-label="Đường dẫn" className="px-4 pt-3 max-md:pt-2 text-xs text-ink-3 min-w-0">
    <ol className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap">{items.map((c, i) => <li key={i} className="flex items-center gap-1 min-w-0">
      {i > 0 && <span aria-hidden="true">›</span>}
      {c.href && i < items.length - 1 ? <a href={c.href} className="hover:text-ink hover:underline underline-offset-4 inline-flex items-center min-h-8">{c.label}</a> : <span aria-current={i === items.length - 1 ? 'page' : undefined} className="text-ink-2 truncate max-w-[40ch]">{c.label}</span>}
    </li>)}</ol>
  </nav>
}

function Shell({ admin = false, active, flush = false, crumbs, children }: { admin?: boolean; active: string; flush?: boolean; crumbs?: Crumb[]; children: ReactNode }) {
  const { db } = useStore()
  const me = useMine()
  const { data: pendingWork } = usePendingWork()
  const attention = attentionCounts(db, pendingWork)
  const pendingCount = admin ? attention.pending ?? 0 : pendingWork?.items.length ?? 0
  const [more, setMore] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const route = useRoute()
  const orderCounts = customerOrderCounts(db)
  const termsReq = db.sales.filter((a) => a.termsRequested).length
  const newLeads = me.sales?.leads.filter((l) => l.status === 'new').length ?? 0
  const overdue = db.orders.filter(o => o.status === 'active' && !['accepted', 'completed'].includes(o.job) && o.dueAt < Date.now()).length

  const [utilities, setUtilities] = useState({ hasResourceProducts: false, hasSalesAgent: false })
  useEffect(() => {
    if (admin) return
    let alive = true
    setUtilities({ hasResourceProducts: false, hasSalesAgent: false })
    void getResourceStorefront().then(products => {
      if (alive) setUtilities(v => ({ ...v, hasResourceProducts: products.length > 0 }))
    }).catch(() => {})
    void getModules().then(modules => {
      if (alive) setUtilities(v => ({ ...v, hasSalesAgent: modules.sales.some(s => s.customer === db.me) }))
    }).catch(() => {})
    return () => { alive = false }
  }, [admin, db.me])
  const toggleCollapsed = () => setCollapsed(v => { const next = !v; try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0') } catch { /* storage unavailable */ } return next })
  const navDB = { ...db, ...utilities }
  const counts: Record<string, number> = admin
    ? { 'hop-thu': attention.total, viec: overdue, 'khach-hang': termsReq }
    : { '': pendingCount, 'don-hang': orderCounts.total, agent: newLeads }
  const tabCounts: Record<string, number | undefined> = admin ? { 'viec-cho': attention.pending ?? undefined, 'hoi-thoai': attention.unread, duyet: attention.qc } : {}
  const flat = menuFor(navDB).map(n => ({ ...n, count: counts[n.id], hot: (counts[n.id] ?? 0) > 0, tabs: n.tabs.map(t => ({ ...t, count: n.id === 'hop-thu' ? tabCounts[t.slug] : undefined })) }))
  const groups: [string, typeof flat][] = [...new Set(flat.map(n => n.group))].map(g => [g, flat.filter(n => n.group === g)])
  const tabs = mobileTabsFor(navDB).map(n => ({ ...n, count: counts[n.id], hot: (counts[n.id] ?? 0) > 0 }))
  const rest = flat.filter(n => !tabs.some(t => t.id === n.id))
  const tabNow = currentTab(flat.find(n => n.id === active), route[0] === (admin ? 'admin' : 'app') ? route[2] : undefined)
  const navLink = (n: typeof flat[number]) => {
    const on = active === n.id
    const subs = on && !collapsed && n.tabs.length > 1 ? n.tabs : []
    return <div key={n.id} className="grid gap-0.5">
      <a href={n.href} aria-current={on && !subs.length ? 'page' : undefined} title={collapsed ? n.label : undefined} aria-label={collapsed ? n.label : undefined}
        className={`relative flex items-center gap-2.5 w-full min-h-9 px-2 py-1.5 rounded-r text-ui transition-colors ${collapsed ? 'justify-center' : ''} ${on ? 'bg-accent-soft text-accent font-medium before:absolute before:left-[-10px] before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-accent' : 'text-ink-2 hover:bg-hover hover:text-ink'}`}>
        <Icon name={n.icon} />{!collapsed && <span className="truncate">{n.label}</span>}
        {collapsed ? ((n.count ?? 0) > 0 && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-accent" />) : <span className="ml-auto"><CountBadge count={n.count} /></span>}
      </a>
      {subs.length > 0 && <ul aria-label={`Các mục trong ${n.label}`} className="grid gap-0.5 ml-[17px] pl-3 border-l border-line">{subs.map(t => <li key={t.slug}>
        <a href={`${n.href}/${t.slug}`} aria-current={tabNow === t.slug ? 'page' : undefined} className={`flex items-center gap-2 min-h-8 px-2 rounded-r text-ui ${tabNow === t.slug ? 'text-ink font-medium bg-hover' : 'text-ink-3 hover:text-ink hover:bg-hover'}`}>
          <span className="truncate">{t.label}</span><span className="ml-auto"><CountBadge count={t.count} /></span>
        </a>
      </li>)}</ul>}
    </div>
  }
  const person = admin ? staffOf(db) : { name: me.customer.name || 'Khách mới', role: me.credit > 0 ? `Credit ${me.credit.toLocaleString('vi-VN')}đ` : 'Khách hàng', initials: (me.customer.name || 'K').split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase() }

  return (
    <div className={`grid ${collapsed ? 'grid-cols-[64px_minmax(0,1fr)]' : 'grid-cols-[232px_minmax(0,1fr)]'} max-md:grid-cols-1 min-h-dvh`}>
      <aside className="bg-side border-r border-line px-2.5 py-3.5 flex flex-col gap-0.5 sticky top-0 h-dvh max-md:hidden min-w-0" aria-label="Điều hướng">
        <div className={`flex items-center gap-2 pb-3 ${collapsed ? 'flex-col' : ''}`}>
          <a href="#/" className="flex items-center gap-2.5 px-2 pt-1 min-w-0 flex-1" aria-label={collapsed ? 'AI Studio' : undefined}>
            <span className="size-6 rounded-r bg-ink text-white grid place-items-center flex-none"><Icon name="spark" size={14} /></span>
            {!collapsed && <div className="min-w-0"><p className="font-medium text-sm leading-tight">AI Studio</p><p className="text-xs text-ink-3 truncate">{admin ? `${staffOf(db).role} studio` : 'Studio sáng tạo AI'}</p></div>}
          </a>
          <button type="button" onClick={toggleCollapsed} aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} aria-expanded={!collapsed} className="size-8 grid place-items-center rounded-r text-ink-3 hover:bg-hover hover:text-ink flex-none"><Icon name={collapsed ? 'expand' : 'collapse'} /></button>
        </div>
        <nav className="grid gap-0.5 overflow-y-auto overflow-x-hidden -mx-2.5 px-2.5" aria-label="Các khu vực">
          {groups.map(([g, items]) => <div key={g} className="grid gap-0.5">{collapsed ? <hr className="my-2 border-line" /> : <p className="text-2xs uppercase tracking-wide text-ink-3 px-2 pt-3.5 pb-1">{g}</p>}{items.map(navLink)}</div>)}
        </nav>
        {!admin && <a href="#/app/dat-viec" aria-label={collapsed ? 'Đặt việc mới' : undefined} className="mt-3 mx-1 inline-flex items-center justify-center gap-1.5 min-h-8 rounded-r bg-accent text-white text-ui font-medium hover:bg-accent-ink"><Icon name="plus" size={14} />{!collapsed && ' Đặt việc mới'}</a>}
        <div className="flex-1" />
        <a href="#/ho-so" title={collapsed ? `${person.name} · ${person.role}` : 'Hồ sơ của tôi'} className={`flex items-center gap-2.5 px-2 pt-3 border-t border-line min-w-0 rounded-r hover:text-ink ${collapsed ? 'justify-center' : ''}`}>
          <span className="size-7 rounded-full bg-hover grid place-items-center text-xs font-medium text-ink-2 flex-none">{person.initials}</span>
          {!collapsed && <span className="min-w-0 flex-1"><span className="block font-medium text-ui leading-tight truncate">{person.name}</span><span className="block text-xs text-ink-3 truncate">{person.role}</span></span>}
        </a>
      </aside>

      <div className="min-w-0 flex flex-col">
        <header className="flex items-center gap-3 max-sm:gap-2 h-[53px] max-md:h-14 px-6 max-md:px-3 border-b border-line bg-white sticky top-0 z-30">
          <a href="#/" className="md:hidden size-11 rounded-r bg-ink text-white grid place-items-center" aria-label="Trang chủ"><Icon name="spark" size={15} /></a>
          <Search admin={admin} pages={flat} />
          {admin && <span className={`max-sm:hidden text-xs font-medium rounded px-2 py-1 whitespace-nowrap ${db.session.staff === 'admin' ? 'bg-ink text-white' : 'bg-accent/10 text-accent'}`}>{staffOf(db).role}{db.session.staff === 'admin' ? ' · toàn quyền' : ''}</span>}
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <ProfileMenu />
            <Bell admin={admin} attention={admin ? attention : undefined} />
          </div>
        </header>
        <main className={`flex-1 min-w-0 ${flush ? '' : 'max-md:pb-24'}`}>{crumbs && <Breadcrumbs items={crumbs} />}<Suspense fallback={<ScreenFallback />}>{children}</Suspense></main>
      </div>

      <nav className="md:hidden fixed inset-x-0 bottom-0 z-40 grid bg-white border-t border-line px-1 pt-1 pb-[calc(4px+env(safe-area-inset-bottom))]" aria-label="Điều hướng chính" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
        {tabs.map((n) => (
          <a key={n.id} href={n.href} aria-current={active === n.id ? 'page' : undefined} className={`relative grid justify-items-center content-center gap-0.5 min-h-[52px] min-w-0 px-0.5 py-1.5 text-2xs ${active === n.id ? 'text-accent font-medium' : 'text-ink-3'}`}>
            <Icon name={n.icon} size={20} /><span className="max-w-full truncate whitespace-nowrap">{n.short}</span>
            <span className="absolute top-0.5 left-1/2 ml-2 [&>span]:px-1.5 [&>span]:py-0 [&>span]:bg-accent [&>span]:text-white [&>span]:text-2xs"><CountBadge count={n.count} /></span>
          </a>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-expanded={more} aria-haspopup="dialog" className={`grid justify-items-center content-center gap-0.5 min-h-[52px] min-w-0 py-1.5 text-2xs ${rest.some((n) => n.id === active) ? 'text-accent font-medium' : 'text-ink-3'}`}><Icon name="more" size={20} /><span className="whitespace-nowrap">Thêm</span></button>
      </nav>
      {more && <MobileMoreSheet items={flat} primary={tabs.map(t => t.id)} active={active} activeTab={tabNow} admin={admin} onClose={() => setMore(false)} />}
    </div>
  )
}

function Bell({ admin, attention }: { admin: boolean; attention?: ReturnType<typeof attentionCounts> }) {
  const { db, readNotifs } = useStore()
  const [open, setOpen] = useState(false)
  const [seenAt, setSeenAt] = useState(() => admin ? adminSeenAt(db.session.member ?? '') : 0)
  useEffect(() => { if (admin) setSeenAt(adminSeenAt(db.session.member ?? '')) }, [admin, db.session.member])
  const box = useRef<HTMLDivElement>(null)
  // Staff snapshots carry no server notifications yet, so the admin bell is derived from real quotes/customers/orders/payments.
  const notifications = admin
    ? [...deriveAdminNotifs(db, seenAt), ...db.notifs.filter((n) => n.forAdmin)].sort((a, b) => b.t - a.t)
    : db.notifs.filter((n) => !n.forAdmin && n.customer === db.me)
  const list = notifications.slice(0, 8)
  const unread = notifications.filter((n) => !n.read).length
  const route = useRoute().join('/')
  // Close on navigation and Esc, so the popover never lingers over the next screen.
  useEffect(() => { setOpen(false) }, [route])
  useEffect(() => {
    if (!open) return
    const on = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('mousedown', on)
    addEventListener('keydown', esc)
    return () => { removeEventListener('mousedown', on); removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => { setOpen((o) => !o) }} aria-label={notificationBellLabel(unread)} title={admin ? ADMIN_NOTIFICATION_HINT : undefined} aria-expanded={open} className="relative size-[34px] max-md:size-11 grid place-items-center rounded-r text-ink-2 hover:bg-soft">
        <Icon name="bell" />{unread > 0 && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-accent" />}
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-80 max-w-[calc(100vw-24px)] bg-white border border-line rounded-r2 shadow-[0_12px_32px_-12px_rgb(0_0_0/.2)] z-50 enter">
          <div className="px-4 py-3 border-b border-line flex flex-wrap gap-2 items-center"><p className="text-sm font-medium flex-1">Thông báo hoạt động</p><Btn size="s" disabled={!unread} onClick={() => { if (admin) { const at = Date.now(); markAdminNotifsRead(db.session.member ?? '', at); setSeenAt(at) } readNotifs(admin) }}>Đánh dấu tất cả đã đọc</Btn></div>
          {attention && <a href="#/admin/hop-thu" onClick={() => setOpen(false)} className="grid gap-0.5 px-4 py-2.5 border-b border-line hover:bg-side">
            <span className="text-ui font-medium">Cần bạn xử lý: <span className="tabular-nums">{attention.total}</span></span>
            <span className="text-xs text-ink-3">Việc chờ {attention.pending ?? '…'} · Chờ kiểm tra {attention.qc} · Tin chưa đọc {attention.unread}</span>
          </a>}
          {admin && <p className="px-4 py-2 text-xs text-ink-3">{ADMIN_NOTIFICATION_HINT}</p>}
          {list.length === 0 ? <p className="p-4 text-[13px] text-ink-3">Chưa có thông báo.</p> : (
            <ul className="max-h-96 overflow-auto">
              {list.map((n) => (
                <li key={n.id}><a href={n.href} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-2.5 hover:bg-side border-t border-line first:border-t-0">
                  <span className={`size-1.5 rounded-full mt-2 flex-none ${n.read ? 'bg-transparent' : 'bg-accent'}`} />
                  <span className="text-[13px] flex-1">{n.text}<span className="block text-xs text-ink-3">{when(n.t)}</span></span>
                </a></li>
              ))}
            </ul>
          )}
          <a href={admin ? '#/admin' : '#/app'} onClick={() => setOpen(false)} className="flex items-center justify-center min-h-11 border-t border-line text-sm text-accent">{admin ? 'Xem tất cả ở Tổng quan' : 'Xem tất cả'}</a>
        </div>
      )}
    </div>
  )
}

// Extra words customers use for a page (old "Việc của tôi" menu, pending quotes).
const SEARCH_KEYWORDS: Record<string, string> = { 'nav:don-hang': 'viec cua toi', 'nav:don-hang/bao-gia': 'viec cua toi cho duyet' }
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
function Search({ admin, pages }: { admin: boolean; pages: NavMenuItem[] }) {
  const { db } = useStore()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const route = useRoute().join('/')
  useEffect(() => { setQ(''); setFocus(false) }, [route])
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); input.current?.focus() } }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
  const term = fold(q.trim())
  const has = (...parts: (string | undefined)[]) => fold(parts.filter(Boolean).join(' ')).includes(term)
  const svc = (id: string) => findService(id)?.short ?? id
  const hits = term ? [
    // Menu pages and hub tabs first, so words like "Việc" or "Báo giá" find the page even without a matching code.
    ...pages.flatMap((n) => [{ k: 'nav:' + n.id, label: `Trang · ${n.label}`, href: n.href, text: n.label }, ...n.tabs.map((t) => ({ k: `nav:${n.id}/${t.slug}`, label: `Trang · ${n.label} › ${t.label}`, href: `${n.href}/${t.slug}`, text: `${n.label} ${t.label}` }))])
      .filter((p) => has(p.text, SEARCH_KEYWORDS[p.k])).slice(0, 4).map(({ k, label, href }) => ({ k, label, href })),
    ...(admin ? (db.quotes ?? []).filter((x) => has(quoteSearchText(x.code), x.brand, svc(x.service), x.orderCode, (db.customers ?? []).find((c) => c.id === x.customer)?.name)).map((x) => ({ k: 'q:' + x.code, label: `${x.code} · Báo giá ${x.brand} · ${quoteStatusLabel(x)}`, href: `#/admin/bao-gia/${encodeURIComponent(x.code)}` })) : []),
    ...db.orders.filter((o) => admin || o.customer === db.me).filter((o) => has(o.code, o.code.replace(/-/g, ''), o.brand, o.service, svc(o.service), o.quoteCode)).map((o) => ({ k: o.code, label: `${o.code} · Đơn ${o.brand}`, href: admin ? `#/admin/viec/${o.code}` : `#/app/don-hang/${o.code}` })),
    ...(admin ? db.customers.filter((c) => has(c.name, c.contact, c.email, c.phone)).map((c) => ({ k: c.id, label: `Khách · ${c.name || c.email}`, href: `#/admin/khach-hang/${c.id}` })) : db.quotes.filter((x) => x.customer === db.me).filter((x) => has(x.code, x.brand, svc(x.service), 'bao gia')).map((x) => ({ k: x.code, label: `${x.code} · Báo giá ${x.brand}`, href: `#/app/bao-gia/${x.code}` }))),
  ].slice(0, 6) : []
  return (
    <div className="relative flex-1 min-w-0 max-w-[380px]">
      <label className="flex items-center gap-2 h-[34px] max-md:h-11 pl-2.5 pr-2 border border-line rounded-r text-ink-3 focus-within:border-[#d4d4d4]">
        <Icon name="search" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} type="search" placeholder="Tìm mã đơn, báo giá…" aria-label="Tìm kiếm" className="flex-1 min-w-0 outline-none bg-transparent text-[13px] text-ink placeholder:text-ink-3" />
        <kbd className="font-mono text-xs px-1.5 rounded border border-line max-sm:hidden">{typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
      </label>
      {focus && term && (
        <ul className="absolute left-0 right-0 top-10 bg-white border border-line rounded-r2 p-1 shadow-[0_12px_32px_-12px_rgb(0_0_0/.2)] z-50">
          {hits.length === 0 ? <li className="px-3 py-2 text-[13px] text-ink-3">Không có kết quả cho “{q}”</li> : hits.map((h) => (
            <li key={h.k}><a href={h.href} onClick={() => setQ('')} className="block px-3 py-2 rounded-r text-[13px] hover:bg-soft">{h.label}</a></li>
          ))}
        </ul>
      )}
    </div>
  )
}
