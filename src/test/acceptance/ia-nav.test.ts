import { createElement } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DB, Mine } from '@/workos/legacy/store'
import type { StaffRole } from '@/workos/lib/staffPermissions'

// Render real screens and the real hash router. Only the store/RPC boundary is replaced.
const state = vi.hoisted(() => ({ db: null as unknown as DB, mine: null as unknown as Mine }))
vi.mock('@/workos/legacy/store', async importOriginal => {
  const actual = await importOriginal<typeof import('@/workos/legacy/store')>()
  return { ...actual, useStore: () => ({ db: state.db, typing: false, hydrateInbox: vi.fn(), hydrateStaff: vi.fn() }), useMine: () => state.mine }
})
vi.mock('@/workos/rpc.functions', () => ({
  rpc: vi.fn(async (_module: string, method: string) => {
    if (method === 'getModules') return { portal: state.db.session.provider ? 'partner' : 'staff', userId: 'user', permissions: [], agents: [], runtimes: [], runs: [], sales: [], offers: [], audit: [], partners: [{ id: 'partner', userId: 'user', name: 'Partner', email: 'partner@example.test', skills: [], status: 'active', share: 0.7, bio: '', bank: '', portfolio: '' }] }
    if (method === 'listPendingWork') return { userId: 'user', items: [] }
    if (method === 'getMyResourceLibrary') return { ok: true, items: [] }
    if (['getResourceStorefront', 'listBrandKits', 'listOwnDataRequests', 'listAgentMemories', 'getWorkServices'].includes(method)) return []
    // Other panels exercise their existing error state, never a simulated integration.
    throw new Error('IA fixture: data unavailable')
  }),
}))
import { Router } from '@/workos/legacy/App'
import { blankDB } from '@/workos/legacy/store'
import { menuFor, mobileTabsFor, resolveAlias, type NavDB } from '@/workos/legacy/nav'

const roles = ['admin', 'manager', 'specialist', 'finance', 'customer', 'partner'] as const
type Role = typeof roles[number]
function fixture(role: Role) {
  const db = blankDB()
  db.me = 'user'
  db.session.client = { loggedIn: true, onboarded: true, email: 'customer@example.test' }
  if (role === 'partner') db.session.provider = 'partner'
  else if (role !== 'customer') {
    db.session.admin = true
    db.session.staff = role
    db.session.member = 'staff'
    db.staff = [{ id: 'staff', role: role as StaffRole, name: 'Staff', active: true, email: '', skills: [], maxQueue: 1, createdAt: 0 }]
  }
  state.db = db
  state.mine = {
    customer: { id: 'user', name: 'Customer', contact: '', email: '', phone: '', industry: '', taxId: '', channel: 'zalo', createdAt: 0, tags: [], note: '' },
    orders: [], quotes: [], payments: [], notifs: [], ledger: [], credit: 0, sales: undefined,
    thread: { id: 'user', customer: 'user', intake: { options: [], optionIdx: 0 }, messages: [], unread: 0, handoff: false, takeover: false, note: '' },
  } as unknown as Mine
  return { ...db, hasResourceProducts: true, hasSalesAgent: true } satisfies NavDB
}
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, writable: true, value: vi.fn() })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/') })

async function visit(hash: string) {
  cleanup()
  window.history.replaceState(null, '', '/' + hash)
  await act(async () => { render(createElement(Router)) })
  await waitFor(() => expect(document.querySelector('[role="status"].p-6 > .animate-pulse, [role="status"] > [class*="animate-pulse"]')).toBeNull(), { timeout: 15000 })
  expect(screen.queryByText('Không tìm thấy trang'), hash).toBeNull()
  expect(screen.queryByText('Bạn chưa được cấp quyền'), hash).toBeNull()
  expect(screen.getAllByRole('heading', { level: 1 }), hash).toHaveLength(1)
}

describe('IA navigation acceptance with real screens', () => {
  it.each(roles)('visits every menu, mobile destination and hub tab for %s', async role => {
    const db = fixture(role)
    if (role === 'partner') {
      await visit('#/doi-tac')
      const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#/doi-tac"]')].map(a => a.hash.replace(/\/$/, ''))
      expect(new Set(links)).toEqual(new Set(['#/doi-tac', '#/doi-tac/cua-toi', '#/doi-tac/thu-nhap', '#/doi-tac/ho-so']))
      for (const href of new Set(links)) await visit(href)
      return
    }
    const destinations = new Set([...menuFor(db), ...mobileTabsFor(db)].flatMap(item => [item.href, ...item.tabs.map(tab => `${item.href}/${tab.slug}`)]))
    for (const hash of destinations) await visit(hash)
  }, 120_000)

  it('keeps unauthorized direct admin tabs blocked', async () => {
    fixture('finance')
    window.history.replaceState(null, '', '/#/admin/viec/bang-viec')
    await act(async () => { render(createElement(Router)) })
    expect(screen.getByText('Bạn chưa được cấp quyền')).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

// Include detail aliases to protect identifiers even when there is no order fixture to render.
it.each([
  ['admin/duyet', 'admin/hop-thu/duyet'],
  ['admin/duyet/AIS-1', 'admin/hop-thu/duyet/AIS-1'],
  ['admin/don-hang', 'admin/viec/don-hang'],
  ['admin/doi-tac/viec/id', 'admin/viec/doi-tac/viec/id'],
  ['admin/trung-tam-agent', 'admin/agent/agent'],
  ['admin/bao-cao', 'admin/tai-chinh/bao-cao'],
  ['admin/kho-tai-nguyen', 'admin/dich-vu/kho'],
  ['admin/agent-khach/customer', 'admin/khach-hang/tro-ly-ban-hang/customer'],
  ['admin/nhan-su', 'admin/cai-dat/nhan-su'],
  ['app/goi-dich-vu', 'app/dat-viec'],
  ['app/goi', 'app/tai-khoan/goi-thang'],
  ['app/viec-cua-toi', 'app/don-hang'],
  ['app/bao-gia', 'app/don-hang/bao-gia'],
  ['app/don-hang/AIS-1/sua', 'app/don-hang/AIS-1/duyet'],
  ['app/don-hang/AIS-1/ban-nhap', 'app/don-hang/AIS-1/duyet'],
])('preserves legacy alias %s → %s', (source, target) => {
  expect(resolveAlias(source.split('/'))?.join('/')).toBe(target)
})
