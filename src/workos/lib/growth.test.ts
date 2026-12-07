import { describe, expect, it } from 'vitest'
import {
  DAY, cohortRetention, discountFor, evaluatePromotion, formatViDate, generateCodes, growthReport, matchesRules, normalizePromotion, normalizeSegment,
  offerDraft, parseViDate, promoState, quoteAmounts, redemptionState, reportCsv, toCsv,
  EMPTY_RULES, type ApplyContext, type CustomerFacts, type GrowthFacts, type Promotion, type Redemption,
} from './growth'

const NOW = Date.parse('2026-12-07T06:00:00Z') // 13:00 Asia/Saigon
const cust = (p: Partial<CustomerFacts> = {}): CustomerFacts => ({ id: 'c1', name: 'Mộc', email: 'm@x', tags: [], plan: null, services: [], health: 'ok', spend: 0, orders: 0, firstOrderAt: null, lastOrderAt: null, createdAt: 0, ...p })
const promo = (p: Partial<Promotion> = {}): Promotion => ({
  id: 'p1', name: 'Tri ân', kind: 'code', discountType: 'percent', value: 10, maxDiscount: null, minOrder: 0, services: [], target: 'all', segment: null, customers: [],
  startsAt: null, endsAt: null, totalLimit: null, perCustomerLimit: null, codeMode: 'shared', code: 'TRIAN', stackable: false, status: 'active', referrer: null, referrerReward: '', note: '', createdAt: 0, updatedAt: 0, ...p,
})
const ctx = (p: Partial<ApplyContext> = {}): ApplyContext => ({ now: NOW, customer: cust(), segment: null, gross: 2_000_000, remaining: 2_000_000, service: 'logo', existing: [], usage: { total: 0, byCustomer: 0 }, ...p })

describe('dates (dd/mm/yyyy, Asia/Saigon)', () => {
  it('parses start and end of the Vietnamese day', () => {
    expect(parseViDate('07/12/2026')).toBe(Date.parse('2026-12-06T17:00:00Z'))
    expect(parseViDate('07/12/2026', true)).toBe(Date.parse('2026-12-07T16:59:59.999Z'))
    expect(parseViDate('')).toBeNull()
    expect(parseViDate('31/02/2026')).toBeNaN()
    expect(parseViDate('2026-12-07')).toBeNaN()
    expect(formatViDate(Date.parse('2026-12-06T17:30:00Z'))).toBe('07/12/2026')
  })
  it('a promotion ending today is still active until 23:59 Vietnam time, then expired', () => {
    const p = promo({ endsAt: parseViDate('07/12/2026', true) })
    expect(promoState(p, Date.parse('2026-12-07T16:59:00Z'))).toBe('active')
    expect(promoState(p, Date.parse('2026-12-07T17:00:00Z'))).toBe('expired')
    expect(promoState(promo({ startsAt: parseViDate('08/12/2026') }), NOW)).toBe('scheduled')
    expect(promoState(promo({ status: 'paused' }), NOW)).toBe('paused')
  })
})

describe('normalizePromotion', () => {
  const base = { name: 'Tết', value: '15', code: 'tet-2027', startsAt: '01/01/2027', endsAt: '31/01/2027' }
  it('accepts a valid shared code and uppercases it', () => {
    const r = normalizePromotion(base)
    expect(r.ok && r.value).toMatchObject({ code: 'TET-2027', value: 15, discountType: 'percent', startsAt: parseViDate('01/01/2027'), endsAt: parseViDate('31/01/2027', true) })
  })
  it('rejects bad values, dates and targets', () => {
    expect(normalizePromotion({ ...base, value: '120' })).toMatchObject({ ok: false })
    expect(normalizePromotion({ ...base, discountType: 'fixed', value: '10.5' })).toMatchObject({ ok: false })
    expect(normalizePromotion({ ...base, endsAt: '31/12/2026' })).toMatchObject({ ok: false, error: expect.stringContaining('trước ngày bắt đầu') })
    expect(normalizePromotion({ ...base, startsAt: '2027-01-01' })).toMatchObject({ ok: false, error: expect.stringContaining('dd/mm/yyyy') })
    expect(normalizePromotion({ ...base, target: 'segment' })).toMatchObject({ ok: false })
    expect(normalizePromotion({ ...base, code: 'a b' })).toMatchObject({ ok: false })
    expect(normalizePromotion({ ...base, totalLimit: '0' })).toMatchObject({ ok: false })
  })
  it('referral needs a referrer and forces shared code, all target and one use per customer', () => {
    expect(normalizePromotion({ ...base, kind: 'referral' })).toMatchObject({ ok: false })
    const r = normalizePromotion({ ...base, kind: 'referral', referrer: 'c9', codeMode: 'unique', target: 'customers', perCustomerLimit: '5' })
    expect(r.ok && r.value).toMatchObject({ codeMode: 'shared', target: 'all', perCustomerLimit: 1, referrer: 'c9' })
  })
})

describe('segments', () => {
  it('rules are AND across fields, OR within a field', () => {
    const c = cust({ tags: ['VIP'], health: 'risk', spend: 6_000_000, orders: 3, lastOrderAt: NOW - 70 * DAY, services: ['logo'] })
    expect(matchesRules({ ...EMPTY_RULES, tags: ['vip', 'x'], health: ['risk'], minSpend: 5_000_000, lastOrderOlderThanDays: 60, buyer: 'returning' }, c, NOW)).toBe(true)
    expect(matchesRules({ ...EMPTY_RULES, lastOrderWithinDays: 30 }, c, NOW)).toBe(false)
    expect(matchesRules({ ...EMPTY_RULES, buyer: 'new' }, c, NOW)).toBe(false)
    expect(matchesRules({ ...EMPTY_RULES, services: ['video'] }, c, NOW)).toBe(false)
    expect(matchesRules({ ...EMPTY_RULES, maxSpend: 1_000_000 }, c, NOW)).toBe(false)
  })
  it('validates manual lists and spend bounds', () => {
    expect(normalizeSegment({ name: 'A', kind: 'rules' })).toMatchObject({ ok: false })
    expect(normalizeSegment({ name: 'Tay', kind: 'manual', customers: [] })).toMatchObject({ ok: false })
    expect(normalizeSegment({ name: 'Chi', rules: { minSpend: 5, maxSpend: 1 } })).toMatchObject({ ok: false })
    const ok = normalizeSegment({ name: 'Rủi ro', rules: { health: ['risk', 'bogus'], buyer: 'once', minSpend: '1000' } })
    expect(ok.ok && ok.value.rules).toMatchObject({ health: ['risk'], buyer: 'once', minSpend: 1000, maxSpend: null })
  })
})

describe('evaluatePromotion and discounts', () => {
  it('computes percent with cap and fixed never above the amount', () => {
    expect(discountFor({ discountType: 'percent', value: 15, maxDiscount: 200_000 }, 2_000_000)).toBe(200_000)
    expect(discountFor({ discountType: 'percent', value: 15, maxDiscount: null }, 999_999)).toBe(150_000)
    expect(discountFor({ discountType: 'fixed', value: 500_000, maxDiscount: null }, 300_000)).toBe(300_000)
    expect(evaluatePromotion(promo(), ctx())).toEqual({ ok: true, discount: 200_000 })
  })
  it('enforces status, window, target, services, minimum, stacking and limits', () => {
    const no = (p: Promotion, c: ApplyContext = ctx()) => { const r = evaluatePromotion(p, c); return r.ok ? '' : r.reason }
    expect(no(promo({ status: 'draft' }))).toMatch('chưa được kích hoạt')
    expect(no(promo({ endsAt: NOW - 1 }))).toMatch('hết hạn')
    expect(no(promo({ startsAt: NOW + DAY }))).toMatch('áp dụng từ')
    expect(no(promo({ target: 'customers', customers: ['c2'] }))).toMatch('không áp dụng')
    expect(no(promo({ target: 'segment', segment: 's1' }), ctx({ segment: { id: 's1', name: 'x', description: '', kind: 'rules', rules: { ...EMPTY_RULES, health: ['risk'] }, customers: [], archived: false, createdAt: 0, updatedAt: 0 } }))).toMatch('không áp dụng')
    expect(no(promo({ services: ['video'] }))).toMatch('dịch vụ')
    expect(no(promo({ minOrder: 3_000_000 }))).toMatch('tối thiểu')
    expect(no(promo(), ctx({ existing: [{ promotion: 'p1', stackable: true }] }))).toMatch('đã được áp dụng')
    expect(no(promo({ stackable: true }), ctx({ existing: [{ promotion: 'p0', stackable: false }] }))).toMatch('dùng chung')
    expect(evaluatePromotion(promo({ stackable: true }), ctx({ existing: [{ promotion: 'p0', stackable: true }], remaining: 1_500_000 }))).toEqual({ ok: true, discount: 150_000 })
    expect(no(promo({ totalLimit: 5 }), ctx({ usage: { total: 5, byCustomer: 0 } }))).toMatch('hết lượt')
    expect(no(promo({ perCustomerLimit: 1 }), ctx({ usage: { total: 0, byCustomer: 1 } }))).toMatch('hết lượt')
    expect(no(promo(), ctx({ codeOwner: 'c2' }))).toMatch('khách khác')
    expect(no(promo(), ctx({ codeUsed: true }))).toMatch('đã được dùng')
  })
  it('first-order and referral codes only work for customers without orders, never for the referrer', () => {
    expect(evaluatePromotion(promo({ kind: 'first_order' }), ctx({ customer: cust({ orders: 1 }) }))).toMatchObject({ ok: false })
    expect(evaluatePromotion(promo({ kind: 'referral', referrer: 'c1' }), ctx())).toMatchObject({ ok: false, reason: expect.stringContaining('chính mình') })
    expect(evaluatePromotion(promo({ kind: 'referral', referrer: 'c9' }), ctx())).toMatchObject({ ok: true })
  })
  it('quote amounts keep the deposit share (100% stays 100%)', () => {
    expect(quoteAmounts(2_000_000, 1_000_000, 200_000)).toEqual({ total: 1_800_000, depositAmount: 900_000 })
    expect(quoteAmounts(400_000, 400_000, 50_000)).toEqual({ total: 350_000, depositAmount: 350_000 })
    expect(quoteAmounts(100, 50, 500)).toEqual({ total: 0, depositAmount: 0 })
  })
})

describe('codes and drafts', () => {
  it('generates unique codes without ambiguous characters', () => {
    let i = 0
    const seq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
    const codes = generateCodes('tri ân', 2, new Set(), () => seq[i++ % seq.length])
    expect(codes).toEqual(['TRIN-AAAAAA', 'TRIN-SSSSSS'])
    expect(generateCodes('x', 50, new Set()).every(c => /^X-[A-HJ-NP-Z2-9]{6}$/.test(c))).toBe(true)
  })
  it('offer draft is text only with the code and end date', () => {
    const t = offerDraft(promo({ endsAt: parseViDate('31/12/2026', true), minOrder: 1_000_000 }), { customerName: 'Mộc', code: 'TRIAN' })
    expect(t).toContain('Chào Mộc,')
    expect(t).toContain('Mã của bạn: TRIAN')
    expect(t).toContain('31/12/2026')
    expect(t).toContain('1.000.000đ')
  })
})

describe('reports', () => {
  const red = (p: Partial<Redemption>): Redemption => ({ id: 'r', promotion: 'p1', code: 'TRIAN', customer: 'c1', quote: 'q1', quoteCode: 'BG-1', amount: 200_000, gross: 2_000_000, status: 'applied', referrer: null, at: NOW - 5 * DAY, by: 'staff', ...p })
  const facts: GrowthFacts = {
    generatedAt: NOW,
    customers: [cust({ id: 'c1', orders: 1 }), cust({ id: 'c2', orders: 2 }), cust({ id: 'c3' })],
    segments: [{ id: 's1', name: 'Quay lại', description: '', kind: 'rules', rules: { ...EMPTY_RULES, buyer: 'returning' }, customers: [], archived: false, createdAt: 0, updatedAt: 0 }],
    promotions: [promo(), promo({ id: 'p2', name: 'Khác', code: 'KHAC' })],
    redemptions: [
      red({ id: 'r1' }), // used: order o1, first order of c1
      red({ id: 'r2', quote: 'q2', quoteCode: 'BG-2', customer: 'c2', amount: 100_000 }), // used on c2's 2nd order
      red({ id: 'r3', quote: 'q3', quoteCode: 'BG-3', customer: 'c3' }), // pending (open quote)
      red({ id: 'r4', quote: 'q4', quoteCode: 'BG-4', customer: 'c3' }), // quote expired → released
      red({ id: 'r5', quote: 'q5', status: 'released' }),
      red({ id: 'r6', promotion: 'p2', quote: 'q6', at: NOW - 200 * DAY }),
    ],
    orders: [
      { id: 'o1', code: 'A1', customer: 'c1', quote: 'q1', total: 1_800_000, paid: 1_800_000, status: 'completed', createdAt: NOW - 4 * DAY },
      { id: 'o0', code: 'A0', customer: 'c2', quote: 'qx', total: 1_000_000, paid: 1_000_000, status: 'completed', createdAt: NOW - 100 * DAY },
      { id: 'o2', code: 'A2', customer: 'c2', quote: 'q2', total: 900_000, paid: 450_000, status: 'active', createdAt: NOW - 3 * DAY },
      { id: 'o6', code: 'A6', customer: 'c9', quote: 'q6', total: 500_000, paid: 500_000, status: 'completed', createdAt: NOW - 199 * DAY },
    ],
    quotes: [
      { id: 'q3', status: 'sent', expiresAt: NOW + DAY, order: null },
      { id: 'q4', status: 'sent', expiresAt: NOW - DAY, order: null },
    ],
  }
  it('classifies redemptions', () => {
    const quotes = new Map(facts.quotes.map(q => [q.id, q])), oq = new Map(facts.orders.map(o => [o.quote, o]))
    expect(facts.redemptions.map(r => redemptionState(r, quotes, oq, NOW))).toEqual(['used', 'used', 'pending', 'released', 'released', 'used'])
  })
  it('computes KPIs, per-program ROI and per-segment numbers for the period', () => {
    const r = growthReport(facts, 30)
    expect(r.kpi).toMatchObject({ redemptions: 3, used: 2, pending: 1, discount: 300_000, revenue: 2_250_000, newCustomers: 1, newViaPromo: 1, activeCustomers: 2, repeatCustomers: 1, repeatRate: 50, roi: 6.5 })
    expect(r.programs.find(p => p.id === 'p1')).toMatchObject({ redemptions: 3, used: 2, discount: 300_000, revenue: 2_250_000, newCustomers: 1, roi: 6.5 })
    expect(r.programs.find(p => p.id === 'p2')).toMatchObject({ redemptions: 0, roi: null })
    expect(r.segments[0]).toMatchObject({ members: 1, buyers: 1, orders: 1, revenue: 450_000, redemptions: 1, avgOrder: 450_000 })
    expect(growthReport(facts, 0).kpi).toMatchObject({ redemptions: 4, discount: 500_000, newCustomers: 3 })
  })
  it('counts stacked codes on one order once for revenue', () => {
    const f = { ...facts, redemptions: [red({ id: 'a' }), red({ id: 'b', promotion: 'p2', amount: 50_000 })] }
    expect(growthReport(f, 30).kpi).toMatchObject({ discount: 250_000, revenue: 1_800_000 })
  })
  it('cohort retention by first-order month (Vietnam calendar)', () => {
    const at = (iso: string) => Date.parse(iso)
    const rows = cohortRetention([
      { customer: 'a', createdAt: at('2026-10-31T18:00:00Z'), status: 'completed' }, // 01/11 in Vietnam
      { customer: 'a', createdAt: at('2026-12-02T00:00:00Z'), status: 'completed' },
      { customer: 'b', createdAt: at('2026-11-10T00:00:00Z'), status: 'completed' },
      { customer: 'c', createdAt: at('2026-10-05T00:00:00Z'), status: 'completed' },
      { customer: 'c', createdAt: at('2026-11-05T00:00:00Z'), status: 'canceled' },
    ], NOW)
    expect(rows[0]).toEqual({ month: '2026-11', customers: 2, retention: [100, 50, null, null, null, null] })
    expect(rows[1]).toEqual({ month: '2026-10', customers: 1, retention: [100, 0, 0, null, null, null] })
  })
  it('exports CSV with BOM and escaping', () => {
    expect(toCsv([['a,b', 'x"y', null, 3]])).toBe('\uFEFF"a,b","x""y",,3')
    const csv = reportCsv(growthReport(facts, 30))
    expect(csv).toContain('Tiền đã giảm (VND),300000')
    expect(csv).toContain('Tri ân,Mã ưu đãi,Đang chạy,3,2,300000,2250000,1,6.5')
  })
})
