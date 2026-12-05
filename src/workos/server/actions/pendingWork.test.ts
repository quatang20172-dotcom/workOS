import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { listPendingWork } from './pendingWork'

type Row = Record<string, unknown>
let db: Record<string, Row[]>
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'c1', collection: 'users', role: 'customer', active: true })
  db = {
    orders: [
      { id: 'o1', code: 'AIS-1', customer: 'c1', version: 1, jobState: 'input_required', inputRequest: { q: 'Private question', t: 1000 } },
      { id: 'o2', code: 'AIS-2', customer: 'c2', version: 1, jobState: 'input_required', inputRequest: { q: 'Other customer', t: 2000 } },
    ],
    'review-rounds': [
      { id: 'r1', order: 'o1', version: 1, stage: 'client', status: 'pending', dueAt: '2000-01-02T00:00:00Z', createdAt: '2000-01-01T00:00:00Z', note: 'Private note' },
      { id: 'qc1', order: 'o1', version: 1, stage: 'internal_qc', status: 'pending' },
      { id: 'r2', order: 'o2', version: 1, stage: 'client', status: 'pending' },
    ],
    'tool-calls': [{ id: 'tool1', run: 'run1', status: 'pending', arguments: { secret: 'private-argument' }, result: 'private-result' }],
    'agent-runs': [{ id: 'run1', workRequest: 'job1', customer: 'c1', status: 'failed' }],
    'work-requests': [{ id: 'job1', conversation: 'chat1', customer: 'c1', status: 'failed', title: 'Fix job', createdAt: '2000-01-01T00:00:00Z' }],
  }
  // Deliberately ignore the query to verify defense in depth for customer ownership.
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: db[collection] ?? [] }))
})

it('limits a customer to questions and client rounds on their own orders', async () => {
  const result = await listPendingWork()
  expect(result.items.map(i => i.id)).toEqual(['review:r1', 'question:o1'])
  expect(result.items.every(i => i.customer === 'c1')).toBe(true)
  expect(result.items[0]).toMatchObject({ overdue: true, responsible: 'c1', href: '#/app/don-hang/AIS-1/sua' })
  expect(JSON.stringify(result)).not.toMatch(/Private|Other customer|private-argument|private-result/)
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'tool-calls' }))
})
it('scopes a second customer independently', async () => {
  m.currentUser.mockResolvedValue({ id: 'c2', collection: 'users', role: 'customer' })
  expect((await listPendingWork()).items.map(i => i.id).sort()).toEqual(['question:o2', 'review:r2'])
})
it('collects all four kinds for authorized staff without tool payloads', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  const result = await listPendingWork()
  expect(new Set(result.items.map(i => i.kind))).toEqual(new Set(['question', 'review', 'tool', 'job']))
  expect(result.items.find(i => i.kind === 'tool')?.href).toBe('#/admin/trung-tam-agent/tool1')
  expect(result.items.find(i => i.id === 'job:job1')?.href).toBe('#/admin/hop-thu/chat1/job1')
  expect(result.items.filter(i => i.kind === 'job')).toHaveLength(1)
  expect(JSON.stringify(result)).not.toMatch(/arguments|private-argument|private-result/)
})
it('does not read or expose tool calls to staff without tool management permission', async () => {
  m.currentUser.mockResolvedValue({ id: 'staff', collection: 'users', role: 'specialist', permissions: ['work.read', 'agents.read', 'conversations.manage'] })
  expect((await listPendingWork()).items.some(i => i.kind === 'tool')).toBe(false)
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'tool-calls' }))
})
it('does not give finance or unrelated staff customer fallback access', async () => {
  m.currentUser.mockResolvedValue({ id: 'c1', collection: 'users', role: 'finance', permissions: ['finance.read'] })
  expect((await listPendingWork()).items).toEqual([])
  expect(m.find).not.toHaveBeenCalled()
})
it('rejects anonymous and inactive identities', async () => {
  for (const user of [null, { id: 'c1', collection: 'users', role: 'customer', active: false }]) {
    m.currentUser.mockResolvedValue(user)
    await expect(listPendingWork()).rejects.toThrow('đăng nhập')
  }
  expect(m.find).not.toHaveBeenCalled()
})
it('keeps partner, shop and operator customer profiles outside customer inbox access', async () => {
  for (const collection of ['partner-memberships', 'shop-memberships', 'agent-memberships']) {
    db[collection] = [{ userId: 'c1', active: true }]
    expect((await listPendingWork()).items).toEqual([])
    delete db[collection]
  }
})
it('removes resolved items on the next read and does not mutate documents', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  expect((await listPendingWork()).items).toHaveLength(7)
  db.orders.forEach(o => { o.jobState = 'running' })
  db['review-rounds'].forEach(r => { r.status = 'approved' })
  db['tool-calls'][0].status = 'approved'
  db['work-requests'][0].status = 'running'
  db['agent-runs'][0].status = 'running'
  const before = JSON.stringify(db)
  expect((await listPendingWork()).items).toEqual([])
  expect(JSON.stringify(db)).toBe(before)
})
it('ignores old versions and canceled orders', async () => {
  db['review-rounds'][0].version = 0
  db.orders[1].status = 'canceled'
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  const ids = (await listPendingWork()).items.map(i => i.id)
  expect(ids).not.toContain('review:r1')
  expect(ids).not.toContain('review:r2')
  expect(ids).not.toContain('question:o2')
})
it('removes a standalone failed run when a later retry succeeds', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  db['agent-runs'] = [{ id: 'failed', agent: 'agent', customer: 'c1', status: 'failed', createdAt: '2026-01-01', actor: 'admin' }]
  expect((await listPendingWork()).items.map(i => i.id)).toContain('run:failed')
  db['agent-runs'].push({ id: 'retry', agent: 'agent', customer: 'c1', status: 'completed', createdAt: '2026-01-02' })
  expect((await listPendingWork()).items.map(i => i.id)).not.toContain('run:failed')
})
it('does not keep the previous failed run after a linked task is retried', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  db['work-requests'][0].status = 'running'
  expect((await listPendingWork()).items.filter(i => i.kind === 'job')).toEqual([])
})

it('adds unassigned deposits older than four hours to staff attention and removes them after assignment', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  db.orders = [{ id: 'unassigned', code: 'AIS-U', status: 'active', jobState: 'queued', customer: 'c1', dueAt: '2099-01-01' }]
  db.payments = [{ order: 'unassigned', kind: 'deposit', status: 'paid', paidAt: new Date(Date.now() - 5 * 3600000).toISOString() }]
  const item = (await listPendingWork()).items.find(i => i.id === 'unassigned:unassigned')
  expect(item).toMatchObject({ kind: 'job', responsible: null, href: '#/admin/viec/AIS-U', waitingSince: db.payments[0].paidAt })
  db.orders[0].reviewer = 'specialist'
  expect((await listPendingWork()).items.some(i => i.id === 'unassigned:unassigned')).toBe(false)
})
it('does not expose unassigned-deposit staff attention or payment evidence to customers', async () => {
  db.orders = [{ id: 'unassigned', code: 'AIS-U', status: 'active', jobState: 'queued', customer: 'c1' }]
  db.payments = [{ order: 'unassigned', kind: 'deposit', status: 'paid', paidAt: '2000-01-01' }]
  expect((await listPendingWork()).items).toEqual([])
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'payments' }))
})
