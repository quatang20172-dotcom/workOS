import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { NavDB } from '@/workos/legacy/nav'

const state = vi.hoisted(() => ({
  session: { appChecked: true, appLoading: false, appLoadError: '', syncApp: () => Promise.resolve(true) } as { appChecked: boolean; appLoading: boolean; appLoadError: string; syncApp: () => Promise<boolean> },
  db: {
    me: 'customer', orders: [], quotes: [], customers: [], sales: [], notifs: [], threads: [], staff: [],
    session: { admin: true, staff: 'admin', member: 'staff', provider: '', client: { loggedIn: true, email: '', onboarded: true } },
  } as NavDB & { orders: never[]; quotes: never[]; customers: never[]; notifs: never[]; threads: never[] },
}))
vi.mock('@/workos/legacy/store', () => ({
  StoreProvider: ({ children }: { children: ReactNode }) => children,
  useStore: () => ({ db: state.db, ...state.session, logout: vi.fn(), readNotifs: vi.fn() }),
  useMine: () => ({ orders: [], quotes: [], customer: { name: 'Customer' }, credit: 0 }),
  canStaff: (db: NavDB, permission: string) => Boolean(db && permission),
}))
vi.mock('@/workos/actions/appAuth', () => ({ logoutAppUser: vi.fn() }))
// Security boundary behavior is covered separately; these tests isolate hash routing.
vi.mock('@/workos/legacy/components/PasswordSecurity', () => ({ PasswordBoundary: ({ children }: { children: ReactNode }) => children, PasswordPage: () => <div data-testid="PasswordPage" /> }))
vi.mock('@/workos/actions/modules', () => ({ getModules: vi.fn(async () => ({ sales: [] })) }))
vi.mock('@/workos/actions/resources', () => ({ getResourceStorefront: vi.fn(async () => []) }))
vi.mock('@/workos/legacy/components/PendingWork', () => ({
  default: () => <div data-testid="PendingWork" />,
  usePendingWork: () => ({ data: { userId: 'staff', items: [] } }),
}))

vi.mock('@/workos/legacy/screens/client/NewWork', () => ({ default: (props: { code?: string }) => <div data-testid="NewWork">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Packages', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Packages">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/BrandKits', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="BrandKits">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ModuleShopStaff', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModuleShopStaff">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ModuleAgentConsole', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModuleAgentConsole">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ShopInvoices', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ShopInvoices">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/Landing', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Landing">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Dashboard', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Dashboard">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Chat', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Chat">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Quotes', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Quotes">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/QuoteDetail', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="QuoteDetail">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Payment', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Payment">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Orders', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Orders">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/OrderDetail', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="OrderDetail">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Revise', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Revise">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/JobDetail', () => ({ default: (props: { o: { code: string }; tab?: string }) => <div data-testid="JobDetail">{JSON.stringify({ code: props.o.code, tab: props.tab })}</div> }))
vi.mock('@/workos/legacy/screens/admin/AdminDashboard', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="AdminDashboard">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Approvals', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Approvals">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Jobs', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Jobs">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Inbox', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Inbox">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/AdminOrders', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="AdminOrders">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Customers', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Customers">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Finance', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Finance">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Services', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Services">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/ResourceProducts', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ResourceProducts">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Settings', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Settings">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ResetPassword', () => ({ default: () => <div data-testid="ResetPassword" />, isPasswordRecoveryUrl: () => new URLSearchParams(location.search).get('reset') === '1' }))
vi.mock('@/workos/legacy/screens/Login', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Login">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Onboarding', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Onboarding">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Plans', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Plans">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/client/Account', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Account">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/SpecialistHome', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="SpecialistHome">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Team', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Team">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/Reports', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Reports">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/Resources', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="Resources">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/admin/ModuleAgents', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModuleAgents">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ModuleSales', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModuleSales">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ModulePartners', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModulePartners">{JSON.stringify(props)}</div> }))
vi.mock('@/workos/legacy/screens/ModuleWidget', () => ({ default: (props: { selected?: string; code?: string; runtime?: boolean; mine?: boolean }) => <div data-testid="ModuleWidget">{JSON.stringify(props)}</div> }))

import App from '@/workos/legacy/App'

beforeEach(() => {
  state.session = { appChecked: true, appLoading: false, appLoadError: '', syncApp: () => Promise.resolve(true) }
  state.db.session.admin = true
  state.db.session.client.loggedIn = true
  state.db.session.client.onboarded = true
  state.db.session.provider = ''
  state.db.session.staff = 'admin'
  state.db.staff = []
  window.history.replaceState(null, '', '/#/admin')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Legacy hub routing', () => {
  it('replaces the approval alias and preserves its selected order', async () => {
    window.history.replaceState(null, '', '/#/admin/duyet/AIS-1')
    render(<App />)
    expect(window.location.hash).toBe('#/admin/hop-thu/duyet/AIS-1')
    expect(screen.getByText('Đang tải…')).toBeVisible()
    expect(screen.getByRole('searchbox')).toBeVisible()
    expect((await screen.findByTestId('Approvals')).textContent).toContain('AIS-1')
    expect(screen.getAllByRole('link', { name: 'Kiểm tra chất lượng' }).every(link => link.getAttribute('aria-current') === 'page')).toBe(true)
  })
  it('renders NoAccess for an explicit tab without permission', () => {
    state.db.session.staff = 'manager'
    state.db.staff = [{ id: 'staff', name: 'Limited', email: '', role: 'manager', permissions: ['work.read'], active: true, skills: [], maxQueue: 1, createdAt: 0 }]
    window.history.replaceState(null, '', '/#/admin/hop-thu/duyet/AIS-1')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Bạn chưa được cấp quyền' })).toBeTruthy()
    expect(screen.queryByTestId('Approvals')).toBeNull()
  })
  it('keeps order and customer detail identifiers out of tab selection', async () => {
    // B15: an order code under Sản xuất opens the canonical job detail page.
    const orders = state.db.orders
    state.db.orders = [{ code: 'AIS-1' }] as never
    window.history.replaceState(null, '', '/#/admin/viec/AIS-1')
    render(<App />)
    expect((await screen.findByTestId('JobDetail')).textContent).toContain('AIS-1')
    state.db.orders = orders
    window.location.hash = '/admin/khach-hang/customer'
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect((await screen.findByTestId('Customers')).textContent).toContain('customer')
  })
  it('passes customer detail tabs through the hash route while keeping sidebar links', async () => {
    window.history.replaceState(null, '', '/#/admin/khach-hang/customer/credit')
    render(<App />)
    expect((await screen.findByTestId('Customers')).textContent).toContain('"tab":"credit"')
    expect(screen.getByTestId('Customers').textContent).toContain('"selected":"customer"')
    expect(document.querySelector('a[href="#/admin/viec"]')).toBeTruthy()
    window.location.hash = '/admin/khach-hang/customer/thuong-hieu'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(screen.getByTestId('Customers').textContent).toContain('"tab":"thuong-hieu"'))
  })
  it('opens a permitted default tab for finance', async () => {
    state.db.session.staff = 'finance'
    window.history.replaceState(null, '', '/#/admin/viec')
    render(<App />)
    await waitFor(() => expect(window.location.hash).toBe('#/admin/viec/don-hang'))
    expect(await screen.findByTestId('AdminOrders')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Bảng việc' })).toBeNull()
  })
  it('clears search text when the route changes', async () => {
    render(<App />)
    const search = screen.getByRole('searchbox') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'AIS' } })
    expect(search.value).toBe('AIS')
    window.location.hash = '/admin/viec/bang-viec'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(search.value).toBe(''))
  })
  it('opens the one-page new-work flow from the CTA and plans inside account', async () => {
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/app/dat-viec')
    render(<App />)
    expect(await screen.findByTestId('NewWork')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Đặt việc mới' }).getAttribute('href')).toBe('#/app/dat-viec')
    window.location.hash = '/app/tai-khoan/goi-thang'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(screen.getByTestId('Plans')).toBeTruthy())
    expect(screen.queryByTestId('PendingWork')).toBeNull()
  })
})

describe('B22 portal entry points', () => {
  it.each([
    ['/nv', 'shop-staff'],
    ['/doi-tac', 'partner'],
    ['/agent', 'agent'],
    ['/cua-hang', 'shop'],
  ])('requires sign-in at %s before mounting the portal', async (path, portal) => {
    state.db.session.admin = false
    state.db.session.client.loggedIn = false
    window.history.replaceState(null, '', '/#' + path)
    render(<App />)
    expect((await screen.findByTestId('Login')).textContent).toContain('"portal":"' + portal + '"')
    expect(screen.queryByTestId('ModuleShopStaff')).toBeNull()
    expect(screen.queryByTestId('ModulePartners')).toBeNull()
  })
  it('mounts the staff portal for a signed-in customer so the server can check membership', async () => {
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/nv')
    render(<App />)
    expect(await screen.findByTestId('ModuleShopStaff')).toBeTruthy()
    expect(screen.queryByTestId('Login')).toBeNull()
  })
  it('opens registration with order intent from the landing CTA', () => {
    state.db.session.admin = false
    state.db.session.client.loggedIn = false
    window.history.replaceState(null, '', '/#/dang-nhap/dat-viec')
    render(<App />)
    expect(screen.getByTestId('Login').textContent).toContain('"initialMode":"register"')
    expect(screen.getByTestId('Login').textContent).toContain('"orderIntent":true')
  })
  it('keeps explicit onboarding even when the new account already has a name', async () => {
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/app/bat-dau/dat-viec')
    render(<App />)
    expect((await screen.findByTestId('Onboarding')).textContent).toContain('"orderIntent":true')
    expect(screen.queryByTestId('Packages')).toBeNull()
  })
})

describe('B25 public routes and customer order counts', () => {
  it('aliases #/dang-ky to sign-up and shows a 404 for unknown public routes', async () => {
    window.history.replaceState(null, '', '/#/dang-ky')
    render(<App />)
    expect(screen.getByTestId('Login').textContent).toContain('"initialMode":"register"')
    window.location.hash = '/khong-ton-tai'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Về trang chủ' }).getAttribute('href')).toBe('#/')
    window.location.hash = '/bang-gia'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(screen.getByTestId('Landing')).toBeTruthy())
  })
  it('opens the reset page for #/dat-lai-mat-khau and Supabase recovery links', () => {
    window.history.replaceState(null, '', '/?reset=1#access_token=x&type=recovery')
    render(<App />)
    expect(screen.getByTestId('ResetPassword')).toBeTruthy()
    cleanup()
    window.history.replaceState(null, '', '/#/dat-lai-mat-khau')
    render(<App />)
    expect(screen.getByTestId('ResetPassword')).toBeTruthy()
  })
  it('labels the account security tab "Bảo mật" and counts quotes on the matching hub tab', async () => {
    state.db.session.admin = false
    const quotes = state.db.quotes
    state.db.quotes = [{ code: 'BG-1', customer: 'customer', status: 'sent' }] as never
    window.history.replaceState(null, '', '/#/app/don-hang/don')
    render(<App />)
    const tabs = await screen.findByRole('navigation', { name: 'Các mục trong trang' }, { timeout: 15000 })
    expect(tabs.querySelector('a[href="#/app/don-hang/bao-gia"]')!.textContent).toContain('1')
    expect(tabs.querySelector('a[href="#/app/don-hang/don"]')!.textContent).toBe('Đơn')
    state.db.quotes = quotes
    cleanup()
    window.history.replaceState(null, '', '/#/app/tai-khoan/bao-mat')
    render(<App />)
    const current = (await screen.findByRole('navigation', { name: 'Các mục trong trang' }, { timeout: 15000 })).querySelector('a[aria-current="page"]')!
    expect(current.textContent).toBe('Bảo mật')
    expect(current.getAttribute('href')).toBe('#/ho-so/bao-mat')
    expect(await screen.findByTestId('PasswordPage')).toBeTruthy()
  }, 30_000)
})

describe('B26 admin quotes, search and bell', () => {
  const quote = { code: 'BG-C97FF07F', customer: 'c1', service: 'logo', brand: 'Hark Test', status: 'sent', createdAt: Date.now() - 60_000, expiresAt: Date.now() + 3600_000, price: { total: 990_000, depositAmount: 495_000 } }
  beforeEach(() => {
    state.db.quotes = [quote] as never
    state.db.customers = [{ id: 'c1', name: 'Hark Test', contact: 'Khách', email: 'e2e@example.com', phone: '', createdAt: Date.now() - 120_000 }] as never
    localStorage.clear()
  })
  afterEach(() => { state.db.quotes = []; state.db.customers = [] })
  it('finds a quote code in global search and opens the admin quote page', () => {
    render(<App />)
    fireEvent.focus(screen.getByRole('searchbox'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'BG-C97FF07F' } })
    expect(screen.getByRole('link', { name: /BG-C97FF07F · Báo giá Hark Test · Đang chờ/ })).toHaveAttribute('href', '#/admin/bao-gia/BG-C97FF07F')
  })
  it('aliases #/admin/san-xuat/viec to the jobs board instead of a stale 404', async () => {
    window.history.replaceState(null, '', '/#/admin/san-xuat/viec')
    render(<App />)
    await waitFor(() => expect(window.location.hash).toBe('#/admin/viec/bang-viec'))
    expect(await screen.findByTestId('Jobs')).toBeTruthy()
  })
  it('shows derived admin notifications, marks them read and closes on Esc and navigation', async () => {
    render(<App />)
    const bell = screen.getByRole('button', { name: 'Thông báo hoạt động, 2 chưa đọc' })
    fireEvent.click(bell)
    expect(screen.getByText(/Hoạt động mới trong 14 ngày/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Báo giá mới BG-C97FF07F/ })).toHaveAttribute('href', '#/admin/bao-gia/BG-C97FF07F')
    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }))
    expect(screen.getByRole('button', { name: 'Thông báo hoạt động' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByText('Xem tất cả ở Tổng quan')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo hoạt động' }))
    window.location.hash = '/admin/khach-hang/danh-sach'
    fireEvent(window, new HashChangeEvent('hashchange'))
    await waitFor(() => expect(screen.queryByText('Xem tất cả ở Tổng quan')).toBeNull())
  })
})

describe('session check after a reload or deploy', () => {
  it('waits for the first session check instead of showing the sign-in form, then keeps the deep link', async () => {
    state.session = { ...state.session, appChecked: false, appLoading: true }
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/admin/viec/AIS-1?tab=duyet')
    render(<App />)
    expect(await screen.findByText('Đang kiểm tra phiên đăng nhập…')).toBeTruthy()
    expect(screen.queryByTestId('Login')).toBeNull()
    expect(location.hash).toBe('#/admin/viec/AIS-1?tab=duyet')
  })
  it('offers a retry rather than a sign-out when the check failed', async () => {
    const syncApp = vi.fn(() => Promise.resolve(true))
    state.session = { appChecked: false, appLoading: false, appLoadError: 'Không tải được dữ liệu. Vui lòng thử lại.', syncApp }
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/admin/viec/AIS-1')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(syncApp).toHaveBeenCalled()
    expect(screen.queryByTestId('Login')).toBeNull()
  })
  it('still opens the sign-in route directly and shows loading, not "not found", for an order still loading', async () => {
    state.session = { ...state.session, appChecked: false, appLoading: true }
    state.db.session.admin = false
    window.history.replaceState(null, '', '/#/admin/dang-nhap')
    render(<App />)
    expect(await screen.findByTestId('Login')).toBeTruthy()
    cleanup()
    state.session = { ...state.session, appChecked: true, appLoading: true }
    state.db.session.admin = true
    window.history.replaceState(null, '', '/#/admin/viec/AIS-404')
    render(<App />)
    expect(await screen.findByText('Đang tải…')).toBeTruthy()
    expect(screen.queryByText('Không tìm thấy trang')).toBeNull()
  })
})
