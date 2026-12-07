import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MobileMoreSheet } from './components/MobileMoreSheet'
import { Breadcrumbs } from './App'
import { attentionCounts, needsMe, qcQueue } from './lib/attention'
import { menuFor, type NavDB } from './nav'

const fixture = (): NavDB => ({
  me: 'customer', sales: [],
  staff: [{ id: 'staff', name: 'Staff', email: '', role: 'admin', active: true, skills: [], maxQueue: 1, createdAt: 0 }],
  session: { admin: true, staff: 'admin', member: 'staff', provider: '', client: { loggedIn: false, email: '', onboarded: true } },
} as NavDB)

afterEach(cleanup)
describe('Shell navigation', () => {
  it('lists every section with its sub-pages in the phone "Thêm" sheet', () => {
    const items = menuFor(fixture())
    render(<MobileMoreSheet items={items} primary={['', 'hop-thu', 'viec', 'khach-hang']} active="ban-hang" activeTab="bao-gia" admin onClose={() => {}} />)
    expect(screen.getByRole('link', { name: 'Pipeline bán hàng' }).getAttribute('href')).toBe('#/admin/ban-hang/pipeline-ban-hang')
    expect(screen.getByRole('link', { name: 'Báo giá' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Bảng việc' }).getAttribute('href')).toBe('#/admin/viec/bang-viec')
    expect(screen.getAllByRole('link').some(a => a.getAttribute('href') === '#/admin')).toBe(false)
  })
  it('renders breadcrumbs with the last item as the current page', () => {
    render(<Breadcrumbs items={[{ label: 'Sản xuất', href: '#/admin/viec' }, { label: 'Bảng việc', href: '#/admin/viec/bang-viec' }, { label: 'AIS-1' }]} />)
    expect(screen.getByRole('navigation', { name: 'Đường dẫn' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Bảng việc' }).getAttribute('href')).toBe('#/admin/viec/bang-viec')
    expect(screen.getByText('AIS-1').getAttribute('aria-current')).toBe('page')
  })
})
describe('Attention counts', () => {
  const orders = [
    { code: 'A', status: 'active', job: 'pending_approval', reviewer: 'me' },
    { code: 'B', status: 'active', job: 'client_review', reviewer: 'me' },
    { code: 'C', status: 'active', job: 'in_production', reviewer: 'x', reviewRounds: [{ minorChangesStatus: 'pending_studio' }] },
    { code: 'D', status: 'canceled', job: 'qc_review', reviewer: 'me' },
  ]
  it('counts the same queue for the tab, the sidebar and the dashboard', () => {
    const db = { orders, threads: [{ unread: 2 }, { unread: 1 }], session: { staff: 'admin', member: 'me' } }
    const pending = { userId: 'me', items: [{ responsible: 'me' }, { responsible: null }, { responsible: 'other' }] as never }
    expect(attentionCounts(db, pending)).toEqual({ pending: 2, qc: 2, unread: 3, total: 7 })
    expect(attentionCounts(db, null).pending).toBeNull()
    expect(qcQueue({ ...db, session: { staff: 'specialist', member: 'me' } }).map(o => o.code)).toEqual(['A'])
    expect(needsMe({ responsible: 'other' }, 'me')).toBe(false)
  })
})
