import { beforeEach, describe, expect, it, vi } from 'vitest'

type Doc = Record<string, unknown> & { id: string }
const m = vi.hoisted(() => ({ currentUser: vi.fn(), store: {} as Record<string, Doc[]>, locks: new Set<string>(), seq: 0 }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('../growth-locks.server', () => ({
  takeSlot: async (prefix: string, limit: number) => { for (let n = 1; n <= limit; n++) { const id = `${prefix}${n}`; if (!m.locks.has(id)) { m.locks.add(id); return id } } return null },
  releaseSlots: async (ids: string[]) => { for (const id of ids) m.locks.delete(id) },
  slotsWithPrefix: async () => [],
}))
vi.mock('@/workos/lib/payload', () => {
  const col = (c: string) => (m.store[c] ??= [])
  const match = (d: Doc, where?: Record<string, { equals?: unknown }>) => !where || Object.entries(where).every(([k, v]) => String(d[k]) === String(v?.equals))
  const client = {
    find: async ({ collection, where }: { collection: string; where?: Record<string, { equals?: unknown }> }) => ({ docs: col(collection).filter(d => match(d, where)).map(d => structuredClone(d)) }),
    findByID: async ({ collection, id }: { collection: string; id: string }) => { const d = col(collection).find(x => x.id === String(id)); if (!d) throw Object.assign(new Error('Not found'), { status: 404 }); return structuredClone(d) },
    create: async ({ collection, data }: { collection: string; data: Record<string, unknown> }) => { const d = { ...structuredClone(data), id: `${collection}-${++m.seq}`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; col(collection).push(d); return structuredClone(d) },
    update: async ({ collection, id, data }: { collection: string; id: string; data: Record<string, unknown> }) => { const d = col(collection).find(x => x.id === String(id))!; Object.assign(d, structuredClone(data), { updatedAt: new Date().toISOString() }); return structuredClone(d) },
  }
  return { getPayloadClient: async () => client }
})
import { applyMyQuoteCode, applyQuotePromotion, getGrowthData, removeQuotePromotion, savePromotion, saveSegment, setPromotionStatus, generatePromotionCodes } from './growth'

const admin = { id: 'admin', role: 'admin', collection: 'users', active: true }
const specialist = { id: 's', role: 'specialist', collection: 'users', active: true, permissions: ['work.read'] }
const future = new Date(Date.now() + 3 * 86_400_000).toISOString()
const seed = () => {
  m.seq = 0; m.locks.clear()
  m.store = {
    users: [
      { id: 'c1', role: 'customer', name: 'Mộc', email: 'moc@x', tags: ['VIP'], createdAt: '2026-01-01T00:00:00Z' },
      { id: 'c2', role: 'customer', name: 'Sen', email: 'sen@x', createdAt: '2026-01-01T00:00:00Z' },
      { id: 'admin', role: 'admin', name: 'Admin', email: 'a@x' },
    ],
    services: [{ id: 's1', code: 'logo', name: 'Logo', active: true }],
    plans: [], subscriptions: [], payments: [], 'review-rounds': [], orders: [],
    quotes: [
      { id: 'q1', code: 'BG-1', customer: 'c1', service: 's1', status: 'sent', expiresAt: future, subtotal: 2_000_000, total: 2_000_000, depositAmount: 1_000_000 },
      { id: 'q2', code: 'BG-2', customer: 'c2', service: 's1', status: 'sent', expiresAt: future, subtotal: 2_000_000, total: 2_000_000, depositAmount: 1_000_000 },
      { id: 'q3', code: 'BG-3', customer: 'c2', service: 's1', status: 'sent', expiresAt: future, subtotal: 1_000_000, total: 1_000_000, depositAmount: 1_000_000 },
    ],
    'growth-segments': [], 'growth-promotions': [], 'growth-codes': [], 'growth-redemptions': [],
  }
}
const promoInput = { name: 'Tri ân', value: '10', code: 'TRIAN', status: 'active', totalLimit: '1', perCustomerLimit: '1' }
const quote = (id: string) => m.store.quotes.find(q => q.id === id)!

beforeEach(() => { vi.clearAllMocks(); seed() })

describe('permissions', () => {
  it('denies growth data and edits without growth.manage', async () => {
    m.currentUser.mockResolvedValue(specialist)
    await expect(getGrowthData()).rejects.toThrow('không có quyền')
    expect(await savePromotion(promoInput)).toMatchObject({ ok: false })
    expect(await saveSegment({ name: 'VIP', rules: { tags: ['VIP'] } })).toMatchObject({ ok: false })
    expect(m.store['growth-promotions']).toHaveLength(0)
  })
  it('customers cannot use staff actions, staff cannot use the customer action', async () => {
    m.currentUser.mockResolvedValue({ id: 'c1', role: 'customer', collection: 'users', active: true })
    expect(await applyQuotePromotion('BG-1', 'TRIAN')).toMatchObject({ ok: false })
    m.currentUser.mockResolvedValue(admin)
    expect(await applyMyQuoteCode('BG-1', 'TRIAN')).toMatchObject({ ok: false })
  })
})

describe('promotions and segments', () => {
  beforeEach(() => m.currentUser.mockResolvedValue(admin))
  it('saves a segment and returns facts with health and spend, without phone numbers', async () => {
    expect(await saveSegment({ name: 'VIP', rules: { tags: ['vip'] } })).toMatchObject({ ok: true })
    const d = await getGrowthData()
    expect(d.segments[0]).toMatchObject({ name: 'VIP', kind: 'rules' })
    expect(d.customers.map(c => c.id)).toEqual(['c1', 'c2'])
    expect(d.customers[0]).toMatchObject({ tags: ['VIP'], health: 'ok', orders: 0, spend: 0 })
    expect(JSON.stringify(d.customers)).not.toMatch(/phone/)
  })
  it('rejects duplicate shared codes and changing the discount after use', async () => {
    const a = await savePromotion(promoInput)
    expect(a.ok).toBe(true)
    expect(await savePromotion({ ...promoInput, name: 'Khác' })).toMatchObject({ ok: false, error: expect.stringContaining('TRIAN') })
    expect((await applyQuotePromotion('BG-1', 'trian')).ok).toBe(true)
    expect(await savePromotion({ ...promoInput, id: a.ok ? a.id : '', value: '20' })).toMatchObject({ ok: false, error: expect.stringContaining('đã có lượt dùng') })
    expect(await savePromotion({ ...promoInput, id: a.ok ? a.id : '', name: 'Tri ân 2' })).toMatchObject({ ok: true })
  })
  it('unique codes: needs codes before running, one code per target customer', async () => {
    const r = await savePromotion({ name: 'Riêng', value: '50000', discountType: 'fixed', codeMode: 'unique', target: 'customers', customers: ['c2'] })
    const id = r.ok ? r.id : ''
    expect(await setPromotionStatus(id, 'active')).toMatchObject({ ok: false })
    expect(await generatePromotionCodes(id, { perCustomer: true, prefix: 'rieng' })).toEqual({ ok: true, added: 1 })
    expect(await generatePromotionCodes(id, { perCustomer: true })).toMatchObject({ ok: false })
    expect(await setPromotionStatus(id, 'active')).toEqual({ ok: true })
    const code = String(m.store['growth-codes'][0].code)
    expect(code).toMatch(/^RIENG-/)
    expect(await applyQuotePromotion('BG-1', code)).toMatchObject({ ok: false, error: 'Mã này dành cho khách khác.' })
    expect(await applyQuotePromotion('BG-2', code)).toMatchObject({ ok: true, discount: 50_000 })
    expect(await applyQuotePromotion('BG-3', code)).toMatchObject({ ok: false })
  })
})

describe('apply on quotes', () => {
  beforeEach(() => m.currentUser.mockResolvedValue(admin))
  it('discounts the quote total and deposit, records the redemption and enforces the total limit', async () => {
    await savePromotion(promoInput)
    expect(await applyQuotePromotion('BG-1', 'TRIAN')).toEqual({ ok: true, discount: 200_000, total: 1_800_000, name: 'Tri ân' })
    expect(quote('q1')).toMatchObject({ total: 1_800_000, depositAmount: 900_000, discount: 200_000, grossTotal: 2_000_000, grossDeposit: 1_000_000 })
    expect(m.store['growth-redemptions'][0]).toMatchObject({ code: 'TRIAN', customer: 'c1', quoteCode: 'BG-1', amount: 200_000, status: 'applied', by: 'staff' })
    expect(await applyQuotePromotion('BG-2', 'TRIAN')).toMatchObject({ ok: false, error: 'Mã đã hết lượt sử dụng.' })
    expect(quote('q2').total).toBe(2_000_000)
    expect([...m.locks].filter(l => l.startsWith('t:'))).toHaveLength(1)
  })
  it('removing a code restores the amounts and frees the slot for another customer', async () => {
    await savePromotion(promoInput)
    await applyQuotePromotion('BG-1', 'TRIAN')
    const pid = String(m.store['growth-promotions'][0].id)
    expect(await removeQuotePromotion('BG-1', pid)).toEqual({ ok: true })
    expect(quote('q1')).toMatchObject({ total: 2_000_000, depositAmount: 1_000_000, discount: 0, promotions: [] })
    expect(m.store['growth-redemptions'][0]).toMatchObject({ status: 'released', releaseReason: 'removed' })
    expect(m.locks.size).toBe(0)
    expect(await applyQuotePromotion('BG-2', 'TRIAN')).toMatchObject({ ok: true })
  })
  it('reclaims a slot held by an expired quote', async () => {
    await savePromotion(promoInput)
    await applyQuotePromotion('BG-1', 'TRIAN')
    quote('q1').expiresAt = new Date(Date.now() - 1000).toISOString()
    expect(await applyQuotePromotion('BG-2', 'TRIAN')).toMatchObject({ ok: true })
    expect(m.store['growth-redemptions'][0]).toMatchObject({ status: 'released', releaseReason: 'quote_closed' })
  })
  it('never touches a quote that has an order or a paid payment', async () => {
    await savePromotion({ ...promoInput, totalLimit: '' })
    m.store.orders.push({ id: 'o1', quote: 'q1', customer: 'c1', status: 'awaiting_deposit', total: 2_000_000, paid: 0 })
    expect(await applyQuotePromotion('BG-1', 'TRIAN')).toMatchObject({ ok: false, error: expect.stringContaining('đã tạo đơn') })
    m.store.payments.push({ id: 'p1', quote: 'q2', status: 'paid' })
    expect(await applyQuotePromotion('BG-2', 'TRIAN')).toMatchObject({ ok: false })
    quote('q3').status = 'rejected'
    expect(await applyQuotePromotion('BG-3', 'TRIAN')).toMatchObject({ ok: false, error: expect.stringContaining('đang chờ') })
    expect(m.store['growth-redemptions']).toHaveLength(0)
    expect(m.locks.size).toBe(0)
  })
  it('stacking: a second non-stackable code is refused; stackable codes add up on the remaining amount', async () => {
    await savePromotion({ ...promoInput, totalLimit: '', stackable: true })
    await savePromotion({ name: 'Thêm', value: '100000', discountType: 'fixed', code: 'THEM', status: 'active', stackable: true })
    await savePromotion({ name: 'Đơn lẻ', value: '5', code: 'DONLE', status: 'active' })
    expect(await applyQuotePromotion('BG-1', 'TRIAN')).toMatchObject({ ok: true, discount: 200_000 })
    expect(await applyQuotePromotion('BG-1', 'DONLE')).toMatchObject({ ok: false, error: expect.stringContaining('dùng chung') })
    expect(await applyQuotePromotion('BG-1', 'THEM')).toMatchObject({ ok: true, discount: 100_000, total: 1_700_000 })
    expect(quote('q1')).toMatchObject({ total: 1_700_000, depositAmount: 850_000 })
    expect(await applyQuotePromotion('BG-1', 'TRIAN')).toMatchObject({ ok: false })
  })
  it('a 100% deposit quote stays 100% after the discount', async () => {
    await savePromotion({ ...promoInput, totalLimit: '' })
    await applyQuotePromotion('BG-3', 'TRIAN')
    expect(quote('q3')).toMatchObject({ total: 900_000, depositAmount: 900_000 })
  })
})

describe('customer checkout', () => {
  it('applies on the customer’s own quote only, and first-order codes only for customers without orders', async () => {
    m.currentUser.mockResolvedValue(admin)
    await savePromotion({ name: 'Đơn đầu', kind: 'first_order', value: '20', code: 'DAUTIEN', status: 'active' })
    m.store.orders.push({ id: 'old', customer: 'c1', service: 's1', status: 'completed', total: 1, paid: 1, createdAt: '2026-06-01T00:00:00Z' })
    m.currentUser.mockResolvedValue({ id: 'c2', role: 'customer', collection: 'users', active: true })
    expect(await applyMyQuoteCode('BG-1', 'DAUTIEN')).toMatchObject({ ok: false, error: 'Không tìm thấy báo giá.' })
    expect(await applyMyQuoteCode('BG-2', 'dautien')).toMatchObject({ ok: true, discount: 400_000 })
    expect(m.store['growth-redemptions'][0]).toMatchObject({ by: 'customer', customer: 'c2' })
    expect(await applyMyQuoteCode('BG-3', 'DAUTIEN')).toMatchObject({ ok: false, error: 'Bạn đã dùng hết lượt của mã này.' })
    m.currentUser.mockResolvedValue({ id: 'c1', role: 'customer', collection: 'users', active: true })
    m.store.quotes.push({ id: 'q4', code: 'BG-4', customer: 'c1', service: 's1', status: 'sent', expiresAt: future, subtotal: 1, total: 1_000_000, depositAmount: 500_000 })
    expect(await applyMyQuoteCode('BG-4', 'DAUTIEN')).toMatchObject({ ok: false, error: 'Mã chỉ dành cho đơn đầu tiên.' })
  })
  it('locks out after repeated wrong codes', async () => {
    m.currentUser.mockResolvedValue({ id: 'c2', role: 'customer', collection: 'users', active: true })
    for (let i = 0; i < 8; i++) expect(await applyMyQuoteCode('BG-2', `SAI${i}X`)).toMatchObject({ ok: false, error: 'Mã ưu đãi không đúng.' })
    expect(await applyMyQuoteCode('BG-2', 'SAI9X')).toMatchObject({ ok: false, error: expect.stringContaining('quá nhiều lần') })
  })
})
