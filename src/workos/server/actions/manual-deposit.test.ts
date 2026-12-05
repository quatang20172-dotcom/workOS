import { beforeEach, expect, it, vi } from 'vitest'

type Doc = Record<string, any>
const db: Record<string, Doc[]> = {}
const match = (doc: Doc, where?: Record<string, any>): boolean => {
  if (!where) return true
  if (where.and) return where.and.every((w: Record<string, any>) => match(doc, w))
  return Object.entries(where).every(([k, v]) => String(doc[k]) === String((v as { equals: unknown }).equals))
}
const m = vi.hoisted(() => ({ currentUser: vi.fn() }))
const fake = {
  find: vi.fn(async ({ collection, where }: { collection: string; where?: Record<string, any> }) => ({ docs: (db[collection] ?? []).filter(d => match(d, where)) })),
  findByID: vi.fn(async ({ collection, id }: { collection: string; id: string }) => {
    const doc = (db[collection] ?? []).find(d => String(d.id) === String(id))
    if (!doc) throw new Error('not found')
    return doc
  }),
  create: vi.fn(async ({ collection, data }: { collection: string; data: Doc }) => { const doc = { id: data.id ?? `${collection}-${(db[collection] ??= []).length + 1}`, ...data }; (db[collection] ??= []).push(doc); return doc }),
  update: vi.fn(async ({ collection, id, data }: { collection: string; id: string; data: Doc }) => { const doc = db[collection].find(d => String(d.id) === String(id))!; Object.assign(doc, data); return doc }),
}
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => fake }))
vi.mock('@/workos/lib/resource-commerce', () => ({ fulfillDigitalPurchase: vi.fn() }))

import { confirmManualDeposit } from './payment'

const admin = { id: 'staff-1', collection: 'users', role: 'admin', active: true, name: 'Hark Ops' }
beforeEach(() => {
  vi.clearAllMocks()
  for (const k of Object.keys(db)) delete db[k]
  db.services = [{ id: 'svc-logo', code: 'logo', slaDays: 3, active: true }]
  db.quotes = [{ id: 'q1', code: 'BG-C97FF07F', customer: 'cust-1', service: 'svc-logo', brand: 'Hark Test', brief: 'Logo tối giản', status: 'sent', total: 990_000, depositAmount: 495_000, includedRevisions: 3, rush: false, expiresAt: new Date(Date.now() + 3600_000).toISOString() }]
  db.orders = []; db.payments = []
  m.currentUser.mockResolvedValue(admin)
})

it('requires finance.manage, a reference and a reason', async () => {
  m.currentUser.mockResolvedValueOnce({ id: 's2', collection: 'users', role: 'specialist', active: true })
  expect(await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: 'FT123', reason: 'Khách chuyển khoản' })).toMatchObject({ ok: false, error: expect.stringContaining('quyền') })
  expect(await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: '', reason: 'Khách chuyển khoản' })).toMatchObject({ ok: false, error: expect.stringContaining('tham chiếu') })
  expect(await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: 'FT123', reason: 'abc' })).toMatchObject({ ok: false, error: expect.stringContaining('lý do') })
  expect(fake.create).not.toHaveBeenCalled()
})

it('moves a pending quote into an active queued order exactly like a settled deposit, with an audit trail', async () => {
  const result = await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: 'KIEM-THU-0512', reason: 'Kiểm thử luồng E2E production' })
  expect(result).toMatchObject({ ok: true })
  const order = db.orders[0]
  expect(order).toMatchObject({ customer: 'cust-1', quote: 'q1', status: 'active', jobState: 'queued', paid: 495_000, total: 990_000 })
  expect(db.quotes[0]).toMatchObject({ status: 'accepted', order: order.id })
  const payment = db.payments[0]
  expect(payment).toMatchObject({ kind: 'deposit', amount: 495_000, status: 'paid', customer: 'cust-1' })
  expect(payment.reference).toMatch(/^THU-CONG-/)
  expect(payment.gatewayReference).toContain('KIEM-THU-0512')
  expect(order.events.at(-1)).toMatchObject({ internal: true, actor: 'admin', text: expect.stringContaining('THỦ CÔNG') })
  expect(order.events.at(-1).text).toContain('Kiểm thử luồng E2E production')
  expect(db['module-audit'][0].text).toContain(order.code)
})

it('is idempotent once the deposit is covered and refuses expired quotes', async () => {
  const first = await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: 'FT1', reason: 'Khách chuyển khoản' })
  const again = await confirmManualDeposit({ quoteCode: 'BG-C97FF07F', reference: 'FT2', reason: 'Bấm lại lần hai' })
  expect(again).toMatchObject({ ok: true, alreadyPaid: true, orderCode: first.ok ? first.orderCode : '' })
  expect(db.payments.filter(p => p.status === 'paid')).toHaveLength(1)
  db.quotes.push({ ...db.quotes[0], id: 'q2', code: 'BG-OLD', status: 'sent', order: undefined, expiresAt: new Date(Date.now() - 1000).toISOString() })
  expect(await confirmManualDeposit({ quoteCode: 'BG-OLD', reference: 'FT3', reason: 'Khách chuyển khoản' })).toMatchObject({ ok: false, error: expect.stringContaining('hết hạn') })
})

it('settles an existing order awaiting deposit and expires its open QR intent', async () => {
  db.orders.push({ id: 'o1', code: 'AIS-1', customer: 'cust-1', quote: 'q1', status: 'awaiting_deposit', jobState: 'queued', total: 990_000, paid: 0, events: [] })
  db.quotes[0].status = 'accepted'
  db.payments.push({ id: 'p-qr', order: 'o1', kind: 'deposit', status: 'pending', amount: 495_000, customer: 'cust-1' })
  const result = await confirmManualDeposit({ orderCode: 'AIS-1', reference: 'FT9', reason: 'Khách chuyển khoản ngoài cổng' })
  expect(result).toEqual({ ok: true, orderCode: 'AIS-1' })
  expect(db.payments.find(p => p.id === 'p-qr')?.status).toBe('expired')
  expect(db.orders[0]).toMatchObject({ status: 'active', paid: 495_000 })
})
