import { describe, expect, it } from 'vitest'
import { ADMIN_NAV, canNav, isTabSlug, menuFor, mobileTabsFor, resolveAlias, type NavDB } from './nav'
import type { StaffPermission, StaffRole } from '../lib/staffPermissions'

export function fixture(role: StaffRole = 'admin', custom?: StaffPermission[]): NavDB {
  return {
    me: 'customer', sales: [],
    staff: [{ id: 'staff', name: 'Staff', email: '', role, permissions: custom, active: true, skills: [], maxQueue: 1, createdAt: 0 }],
    session: { admin: true, staff: role, member: 'staff', provider: '', client: { loggedIn: false, email: '', onboarded: true } },
  }
}
describe('Role navigation', () => {
  it.each([
    ['admin', ['', 'hop-thu', 'viec', 'ban-hang', 'khach-hang', 'dich-vu', 'tang-truong', 'tai-chinh', 'agent', 'ket-noi', 'cai-dat']],
    ['manager', ['', 'hop-thu', 'viec', 'ban-hang', 'khach-hang', 'tai-chinh', 'agent']],
    ['specialist', ['', 'hop-thu', 'viec', 'ban-hang', 'khach-hang']],
    ['finance', ['', 'khach-hang', 'tai-chinh', 'viec']],
  ] as [StaffRole, string[]][])('filters sections for %s', (role, expected) => {
    expect(menuFor(fixture(role)).map(n => n.id).sort()).toEqual([...expected].sort())
  })
  it('shows Tăng trưởng to admins and to managers only when growth.manage is granted', () => {
    expect(menuFor(fixture('admin')).find(n => n.id === 'tang-truong')?.tabs.map(t => t.slug)).toEqual(['tong-quan', 'chuong-trinh', 'nhom-khach', 'bao-cao'])
    expect(menuFor(fixture('manager')).some(n => n.id === 'tang-truong')).toBe(false)
    expect(menuFor(fixture('manager', ['growth.manage'])).some(n => n.id === 'tang-truong')).toBe(true)
    expect(menuFor(fixture('specialist', ['growth.manage'])).some(n => n.id === 'tang-truong')).toBe(false)
  })
  it('labels specialists and limits finance production to orders', () => {
    expect(menuFor(fixture('specialist'))[0].label).toBe('Việc của tôi')
    expect(menuFor(fixture('finance')).find(n => n.id === 'viec')?.tabs.map(t => t.slug)).toEqual(['don-hang'])
  })
  it('filters custom permissions at both section and tab level', () => {
    const db = fixture('manager', ['approvals.manage'])
    expect(menuFor(db).map(n => n.id)).toEqual(['hop-thu', 'viec', 'ban-hang'])
    expect(menuFor(db)[0].tabs.map(t => t.slug)).toEqual(['viec-cho', 'duyet'])
    const conversations = ADMIN_NAV.find(n => n.id === 'hop-thu')!.tabs.find(t => t.slug === 'hoi-thoai')!
    expect(canNav(db, conversations.permissions)).toBe(false)
  })
  it('discovers pipeline for work.read and limits template editing entry to sensible permissions', () => {
    const reader = menuFor(fixture('specialist', ['work.read'])).find(n => n.id === 'viec')!
    expect(reader.label).toBe('Sản xuất')
    expect(reader.tabs.map(t => t.slug)).toEqual(['bang-viec', 'pipeline-san-xuat', 'mau-quy-trinh'])
    const sales = menuFor(fixture('specialist', ['work.read'])).find(n => n.id === 'ban-hang')!
    expect(sales.label).toBe('Bán hàng')
    expect(sales.tabs.map(t => t.slug)).toEqual(['pipeline-ban-hang', 'bao-gia', 'viec-qua-chat'])
    const config = menuFor(fixture('specialist', ['settings.manage'])).find(n => n.id === 'viec')!
    expect(config.tabs.map(t => t.slug)).toEqual(['mau-quy-trinh'])
    expect(menuFor(fixture('manager', ['approvals.manage'])).flatMap(n => n.tabs).some(t => t.slug.startsWith('pipeline'))).toBe(false)
    expect(ADMIN_NAV.find(n => n.id === 'dich-vu')?.tabs.some(t => t.component === 'Workflows')).toBe(false)
  })
  it('shows six customer entries and adds only confirmed utilities', () => {
    const db = fixture()
    db.session.admin = false
    expect(menuFor(db)).toHaveLength(6)
    expect(menuFor({ ...db, hasResourceProducts: true }).at(-1)?.id).toBe('tai-nguyen')
    expect(menuFor({ ...db, hasSalesAgent: true }).at(-1)?.label).toBe('Trợ lý bán hàng cho shop')
    expect(menuFor({ ...db, hasSalesAgent: true, hasResourceProducts: true })).toHaveLength(8)
    expect(mobileTabsFor(db).map(n => n.id)).toEqual(['', 'dat-viec', 'don-hang', 'chat'])
  })
  it.each([
    ['admin', ['', 'hop-thu', 'viec', 'khach-hang']],
    ['manager', ['', 'hop-thu', 'viec', 'agent']],
    ['specialist', ['', 'hop-thu', 'viec']],
    ['finance', ['', 'tai-chinh', 'viec']],
  ] as [StaffRole, string[]][])('selects mobile tabs for %s', (role, ids) => {
    expect(mobileTabsFor(fixture(role)).map(n => n.id)).toEqual(ids)
  })
})
describe('Legacy aliases', () => {
  it.each([
    ['admin/dich-vu/quy-trinh', 'admin/viec/mau-quy-trinh'],
    ['admin/duyet', 'admin/hop-thu/duyet'],
    ['admin/duyet/AIS-1', 'admin/hop-thu/duyet/AIS-1'],
    ['admin/don-hang', 'admin/viec/don-hang'],
    ['admin/bao-gia', 'admin/ban-hang/bao-gia'],
    ['admin/bao-gia/BG-1', 'admin/ban-hang/bao-gia/BG-1'],
    ['admin/viec/bao-gia/BG-1', 'admin/ban-hang/bao-gia/BG-1'],
    ['admin/viec/pipeline-ban-hang', 'admin/ban-hang/pipeline-ban-hang'],
    ['admin/viec/viec-qua-chat/req-1', 'admin/ban-hang/viec-qua-chat/req-1'],
    ['admin/doi-tac/viec/id', 'admin/viec/doi-tac/viec/id'],
    ['admin/trung-tam-agent/call', 'admin/agent/agent/call'],
    ['admin/bao-cao', 'admin/tai-chinh/bao-cao'],
    ['admin/kho-tai-nguyen', 'admin/dich-vu/kho'],
    ['admin/agent-khach/customer', 'admin/khach-hang/tro-ly-ban-hang/customer'],
    ['admin/nhan-su', 'admin/cai-dat/nhan-su'],
    ['app/don-hang/AIS-1/sua', 'app/don-hang/AIS-1/duyet'],
    ['app/don-hang/AIS-1/ban-nhap', 'app/don-hang/AIS-1/duyet'],
    ['app/goi-dich-vu', 'app/dat-viec'],
    ['app/bao-gia', 'app/don-hang/bao-gia'],
    ['app/goi', 'app/tai-khoan/goi-thang'],
    ['app/viec-cua-toi', 'app/don-hang'],
  ])('%s resolves to %s without losing identifiers', (before, after) => {
    expect(resolveAlias(before.split('/'))?.join('/')).toBe(after)
  })
  it.each(['app/bao-gia/BG-1', 'app/don-hang/AIS-1/duyet', 'admin/viec/AIS-1', 'admin/hop-thu/customer/work', 'admin/khach-hang/customer'])('keeps %s', route => {
    expect(resolveAlias(route.split('/'))).toBeNull()
  })
  it('recognizes only fixed slugs', () => {
    expect(isTabSlug('hop-thu', 'duyet')).toBe(true)
    expect(isTabSlug('viec', 'don-hang')).toBe(true)
    for (const id of ['AIS-1', '123e4567-e89b-12d3-a456-426614174000']) {
      expect(isTabSlug('viec', id)).toBe(false)
      expect(isTabSlug('khach-hang', id)).toBe(false)
    }
  })
})

describe('Mobile bottom tabs', () => {
  it('uses short one-line labels for long section names', () => {
    const tabs = mobileTabsFor(fixture('admin'))
    expect(tabs.find(n => n.id === 'viec')?.short).toBe('Sản xuất')
    expect(tabs.find(n => n.id === 'viec')?.label).toBe('Sản xuất')
    expect(tabs.every(n => n.short.length <= 10)).toBe(true)
    expect(mobileTabsFor(fixture('specialist'))[0].short).toBe('Việc của tôi')
  })
})
