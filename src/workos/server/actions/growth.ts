// Growth (Tăng trưởng): segments, promotions/coupons, applying codes on open quotes, and growth report facts.
// Storage is JSON app_docs only. Discounts touch a quote only while it is open, unordered and unpaid, so paid amounts never change.
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import { clientHealthAll } from '@/workos/lib/client-health'
import {
  evaluatePromotion, generateCodes, inSegment, normalizeCode, normalizePromotion, normalizeSegment, quoteAmounts, redemptionState,
  type AppliedPromo, type CustomerFacts, type GrowthFacts, type GrowthOrder, type GrowthQuote, type Promotion, type Redemption, type Segment,
} from '@/workos/lib/growth'
import { APIError } from '../payload-lite'
import { planningRef, type PlanningRow } from '../collections/production-planning-policy'
import { clientHealthFacts, docTime } from '../collections/client-health-facts'
import { effectiveQuoteStatus } from '../collections/quote-lifecycle'
import { releaseSlots, slotsWithPrefix, takeSlot } from '../growth-locks.server'

type Row = PlanningRow
type R<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : 'Không thực hiện được thao tác.' })

async function staff(...allowed: StaffPermission[]) {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (!allowed.some(p => hasStaffPermission(user, p))) throw new APIError('Bạn không có quyền dùng mục Tăng trưởng.', 403)
  return user
}
async function customer() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.role !== 'customer' || user.active === false) throw new APIError('Phiên đăng nhập đã hết hạn.', 401)
  return user
}
async function rows(collection: string): Promise<Row[]> {
  const payload = await getPayloadClient()
  return (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as Row[]
}
const t = (v: unknown) => docTime(v)
const WRONG_CODE = 'Mã ưu đãi không đúng.'

// ── Facts ───────────────────────────────────────────────────────────────────
async function loadCustomerFacts(now = Date.now()) {
  const [users, orders, payments, rounds, subs, plans, services] = await Promise.all([rows('users'), rows('orders'), rows('payments'), rows('review-rounds'), rows('subscriptions'), rows('plans'), rows('services')])
  const health = new Map(clientHealthAll(clientHealthFacts(users, orders, payments, rounds, now), now).map(h => [h.customer, h.level]))
  const serviceCode = new Map(services.map(s => [String(s.id), String(s.code ?? s.id)]))
  const planCode = new Map(plans.map(p => [String(p.id), String(p.code ?? p.id)]))
  const live = orders.filter(o => o.status !== 'canceled')
  const customers: CustomerFacts[] = users.filter(u => u.role === 'customer' && u.active !== false).map(u => {
    const id = String(u.id)
    const mine = live.filter(o => planningRef(o.customer) === id)
    const times = mine.map(o => t(o.createdAt) ?? 0).sort((a, b) => a - b)
    const sub = subs.find(s => planningRef(s.customer) === id && s.status !== 'canceled')
    return {
      id, name: String(u.businessName || u.name || u.email || 'Khách'), email: String(u.email ?? ''),
      tags: Array.isArray(u.tags) ? (u.tags as unknown[]).map(String) : [],
      plan: sub ? planCode.get(planningRef(sub.plan)) ?? null : null,
      services: [...new Set(mine.map(o => serviceCode.get(planningRef(o.service)) ?? ''))].filter(Boolean),
      health: health.get(id) ?? 'ok', spend: mine.reduce((a, o) => a + (Number(o.paid) || 0), 0), orders: mine.length,
      firstOrderAt: times[0] ?? null, lastOrderAt: times.at(-1) ?? null, createdAt: t(u.createdAt) ?? 0,
    }
  })
  return { customers, orders, services, plans, users }
}
const segmentOf = (d: Row): Segment => ({
  id: String(d.id), name: String(d.name ?? ''), description: String(d.description ?? ''), kind: d.kind === 'manual' ? 'manual' : 'rules',
  rules: d.rules as Segment['rules'], customers: Array.isArray(d.customers) ? (d.customers as unknown[]).map(String) : [],
  archived: d.archived === true, createdAt: t(d.createdAt) ?? 0, updatedAt: t(d.updatedAt) ?? 0,
})
const promotionOf = (d: Row): Promotion => ({ ...(d as unknown as Promotion), id: String(d.id), createdAt: t(d.createdAt) ?? 0, updatedAt: t(d.updatedAt) ?? 0 })
const redemptionOf = (d: Row): Redemption => ({ ...(d as unknown as Redemption), id: String(d.id), at: t(d.at) ?? 0 })
const quoteFact = (q: Row): GrowthQuote => ({ id: String(q.id), status: String(q.status ?? ''), expiresAt: t(q.expiresAt), order: planningRef(q.order) || null })
const orderFact = (o: Row): GrowthOrder => ({ id: String(o.id), code: String(o.code ?? o.id), customer: planningRef(o.customer), quote: planningRef(o.quote), total: Number(o.total) || 0, paid: Number(o.paid) || 0, status: String(o.status ?? ''), createdAt: t(o.createdAt) ?? 0 })

export type GrowthCode = { id: string; promotion: string; code: string; customer: string | null; used: boolean }
export type GrowthData = GrowthFacts & {
  codes: GrowthCode[]; services: { code: string; name: string }[]; plans: { code: string; name: string }[]; tags: string[]
  quoteCodes: Record<string, string>; canManage: boolean
}

/** Everything the Tăng trưởng screens need. Customer contact details are limited to name and email. */
export async function getGrowthData(): Promise<GrowthData> {
  const user = await staff('growth.manage')
  const now = Date.now()
  const [{ customers, orders, services, plans }, segments, promotions, redemptions, codes, quotes] = await Promise.all([
    loadCustomerFacts(now), rows('growth-segments'), rows('growth-promotions'), rows('growth-redemptions'), rows('growth-codes'), rows('quotes'),
  ])
  const used = new Set(redemptions.filter(r => r.status !== 'released').map(r => String(r.codeId ?? '')).filter(Boolean))
  return {
    generatedAt: now, customers, segments: segments.map(segmentOf), promotions: promotions.map(promotionOf), redemptions: redemptions.map(redemptionOf),
    orders: orders.map(orderFact), quotes: quotes.map(quoteFact),
    quoteCodes: Object.fromEntries(quotes.map(q => [String(q.id), String(q.code ?? q.id)])),
    codes: codes.map(c => ({ id: String(c.id), promotion: String(c.promotion), code: String(c.code), customer: c.customer ? String(c.customer) : null, used: used.has(String(c.id)) })),
    services: services.filter(s => s.active !== false).map(s => ({ code: String(s.code ?? s.id), name: String(s.name ?? s.code) })),
    plans: plans.map(p => ({ code: String(p.code ?? p.id), name: String(p.name ?? p.code) })),
    tags: [...new Set(customers.flatMap(c => c.tags))].sort((a, b) => a.localeCompare(b, 'vi')),
    canManage: hasStaffPermission(user, 'growth.manage'),
  }
}

// ── Segments ────────────────────────────────────────────────────────────────
export async function saveSegment(input: Record<string, unknown> & { id?: string }): Promise<R<{ id: string }>> {
  try {
    await staff('growth.manage')
    const n = normalizeSegment(input ?? {})
    if (!n.ok) return n
    const payload = await getPayloadClient()
    if (input.id) {
      const prev = await payload.findByID({ collection: 'growth-segments', id: String(input.id), overrideAccess: true, depth: 0 })
      await payload.update({ collection: 'growth-segments', id: String(prev.id), data: { ...n.value, archived: prev.archived === true }, overrideAccess: true, depth: 0 })
      return { ok: true, id: String(prev.id) }
    }
    const doc = await payload.create({ collection: 'growth-segments', data: { ...n.value, archived: false }, overrideAccess: true, depth: 0 })
    return { ok: true, id: String(doc.id) }
  } catch (e) { return fail(e) }
}
export async function archiveSegment(id: string, archived = true): Promise<R> {
  try {
    await staff('growth.manage')
    const payload = await getPayloadClient()
    if (archived) {
      const inUse = (await rows('growth-promotions')).filter(p => p.target === 'segment' && String(p.segment) === String(id) && p.status === 'active')
      if (inUse.length) return { ok: false, error: `Nhóm đang được dùng bởi ${inUse.length} chương trình đang chạy. Bạn tạm dừng chương trình trước.` }
    }
    await payload.update({ collection: 'growth-segments', id: String(id), data: { archived }, overrideAccess: true, depth: 0 })
    return { ok: true }
  } catch (e) { return fail(e) }
}

// ── Promotions and codes ────────────────────────────────────────────────────
async function codeTaken(code: string, exceptPromotion?: string) {
  const [promos, codes] = await Promise.all([rows('growth-promotions'), rows('growth-codes')])
  return promos.some(p => p.codeMode === 'shared' && String(p.code) === code && String(p.id) !== exceptPromotion) || codes.some(c => String(c.code) === code)
}
export async function savePromotion(input: Record<string, unknown> & { id?: string }): Promise<R<{ id: string }>> {
  try {
    await staff('growth.manage')
    const n = normalizePromotion(input ?? {})
    if (!n.ok) return n
    const payload = await getPayloadClient()
    const v = n.value
    if (v.target === 'segment') {
      const seg = await payload.findByID({ collection: 'growth-segments', id: String(v.segment), overrideAccess: true, depth: 0 }).catch(() => null)
      if (!seg || seg.archived) return { ok: false, error: 'Nhóm khách không còn tồn tại.' }
    }
    if (v.codeMode === 'shared' && await codeTaken(v.code, input.id ? String(input.id) : undefined)) return { ok: false, error: `Mã ${v.code} đã được dùng cho chương trình khác.` }
    if (input.id) {
      const prev = await payload.findByID({ collection: 'growth-promotions', id: String(input.id), overrideAccess: true, depth: 0 })
      const used = (await rows('growth-redemptions')).some(r => String(r.promotion) === String(prev.id))
      if (used && (prev.discountType !== v.discountType || Number(prev.value) !== v.value || prev.codeMode !== v.codeMode || (prev.codeMode === 'shared' && prev.code !== v.code))) {
        return { ok: false, error: 'Chương trình đã có lượt dùng nên không đổi được mức giảm hoặc mã. Bạn tạo chương trình mới nếu cần.' }
      }
      await payload.update({ collection: 'growth-promotions', id: String(prev.id), data: v, overrideAccess: true, depth: 0 })
      return { ok: true, id: String(prev.id) }
    }
    const doc = await payload.create({ collection: 'growth-promotions', data: v, overrideAccess: true, depth: 0 })
    return { ok: true, id: String(doc.id) }
  } catch (e) { return fail(e) }
}
export async function setPromotionStatus(id: string, status: 'draft' | 'active' | 'paused'): Promise<R> {
  try {
    await staff('growth.manage')
    if (!['draft', 'active', 'paused'].includes(status)) return { ok: false, error: 'Trạng thái không hợp lệ.' }
    const payload = await getPayloadClient()
    const prev = await payload.findByID({ collection: 'growth-promotions', id: String(id), overrideAccess: true, depth: 0 })
    if (status === 'active' && prev.codeMode === 'unique' && !(await rows('growth-codes')).some(c => String(c.promotion) === String(id))) return { ok: false, error: 'Bạn tạo mã riêng trước khi chạy chương trình.' }
    await payload.update({ collection: 'growth-promotions', id: String(id), data: { status }, overrideAccess: true, depth: 0 })
    return { ok: true }
  } catch (e) { return fail(e) }
}
/** Bulk unique codes: `count` unassigned codes, or one code per target customer when `perCustomer` is set. */
export async function generatePromotionCodes(id: string, opts: { count?: number; prefix?: string; perCustomer?: boolean }): Promise<R<{ added: number }>> {
  try {
    await staff('growth.manage')
    const payload = await getPayloadClient()
    const promo = promotionOf(await payload.findByID({ collection: 'growth-promotions', id: String(id), overrideAccess: true, depth: 0 }))
    if (promo.codeMode !== 'unique') return { ok: false, error: 'Chương trình dùng mã chung, không cần tạo mã riêng.' }
    let owners: (string | null)[] = []
    if (opts.perCustomer) {
      const now = Date.now()
      const { customers } = await loadCustomerFacts(now)
      const existing = new Set((await rows('growth-codes')).filter(c => String(c.promotion) === promo.id && c.customer).map(c => String(c.customer)))
      const seg = promo.target === 'segment' && promo.segment ? segmentOf(await payload.findByID({ collection: 'growth-segments', id: promo.segment, overrideAccess: true, depth: 0 })) : null
      owners = customers.filter(c => promo.target === 'all' || (promo.target === 'customers' ? promo.customers.includes(c.id) : seg ? inSegment(seg, c, now) : false)).map(c => c.id).filter(c => !existing.has(c))
      if (!owners.length) return { ok: false, error: 'Mọi khách trong đối tượng áp dụng đã có mã.' }
    } else {
      const count = Math.floor(Number(opts.count))
      if (!(count >= 1 && count <= 500)) return { ok: false, error: 'Số mã cần từ 1 đến 500.' }
      owners = Array.from({ length: count }, () => null)
    }
    if (owners.length > 2000) return { ok: false, error: 'Tối đa 2.000 mã mỗi lần.' }
    const taken = new Set([...(await rows('growth-codes')).map(c => String(c.code)), ...(await rows('growth-promotions')).map(p => String(p.code ?? ''))])
    const codes = generateCodes(opts.prefix || promo.name, owners.length, taken)
    for (let i = 0; i < codes.length; i++) await payload.create({ collection: 'growth-codes', data: { promotion: promo.id, code: codes[i], customer: owners[i] }, overrideAccess: true, depth: 0 })
    return { ok: true, added: codes.length }
  } catch (e) { return fail(e) }
}

// ── Apply on quotes ─────────────────────────────────────────────────────────
type QuoteDoc = Row & { id: string; customer: unknown; service: unknown; total: number; depositAmount: number; status: string; expiresAt: string }
async function openQuote(code: string, owner?: string) {
  const payload = await getPayloadClient()
  const found = await payload.find({ collection: 'quotes', where: { code: { equals: String(code) } }, limit: 1, depth: 0, overrideAccess: true })
  const quote = found.docs[0] as QuoteDoc | undefined
  if (!quote || (owner && planningRef(quote.customer) !== owner)) throw new APIError('Không tìm thấy báo giá.', 404)
  if (effectiveQuoteStatus(quote) !== 'sent') throw new APIError('Chỉ áp dụng ưu đãi cho báo giá đang chờ chấp nhận.', 409)
  const [orders, payments] = await Promise.all([
    payload.find({ collection: 'orders', where: { quote: { equals: quote.id } }, limit: 1, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'payments', where: { quote: { equals: quote.id } }, limit: 0, depth: 0, overrideAccess: true }),
  ])
  if (quote.order || orders.docs.length || payments.docs.some((p: Row) => p.status === 'paid')) throw new APIError('Báo giá đã tạo đơn hoặc đã có thanh toán nên không đổi giá được nữa.', 409)
  return quote
}
const applied = (q: Row): AppliedPromo[] => Array.isArray(q.promotions) ? q.promotions as AppliedPromo[] : []

async function findCode(code: string) {
  const [promos, codes] = await Promise.all([rows('growth-promotions'), rows('growth-codes')])
  const shared = promos.find(p => p.codeMode === 'shared' && String(p.code) === code)
  if (shared) return { promo: promotionOf(shared), codeDoc: null as Row | null }
  const unique = codes.find(c => String(c.code) === code)
  const promo = unique && promos.find(p => String(p.id) === String(unique.promotion))
  return promo ? { promo: promotionOf(promo), codeDoc: unique ?? null } : null
}

/** Frees slots held by redemptions whose quote expired or was rejected without becoming an order. */
async function reclaimStale(promotion: string, now = Date.now()) {
  const payload = await getPayloadClient()
  const [redemptions, quotes, orders] = await Promise.all([rows('growth-redemptions'), rows('quotes'), rows('orders')])
  const qmap = new Map(quotes.map(q => [String(q.id), quoteFact(q)]))
  const omap = new Map(orders.filter(o => o.quote).map(o => [planningRef(o.quote), orderFact(o)]))
  let freed = 0
  for (const r of redemptions.filter(r => String(r.promotion) === promotion && r.status !== 'released')) {
    if (redemptionState(redemptionOf(r), qmap, omap, now) !== 'released') continue
    await releaseSlots(Array.isArray(r.locks) ? (r.locks as string[]) : [])
    await payload.update({ collection: 'growth-redemptions', id: String(r.id), data: { status: 'released', releasedAt: new Date(now).toISOString(), releaseReason: 'quote_closed' }, overrideAccess: true, depth: 0 })
    freed++
  }
  return freed
}

async function reserve(promo: Promotion, customerId: string, quoteId: string, codeDoc: Row | null) {
  const taken: string[] = []
  const meta = { promotion: promo.id, customer: customerId, quote: quoteId }
  const attempt = async () => {
    const q = await takeSlot(`q:${quoteId}:${promo.id}:`, 1, meta)
    if (!q) return 'Mã đã được áp dụng cho báo giá này.'
    taken.push(q)
    if (codeDoc) { const u = await takeSlot(`u:${codeDoc.id}:`, 1, meta); if (!u) return 'Mã này đã được dùng.'; taken.push(u) }
    if (promo.perCustomerLimit) { const c = await takeSlot(`c:${promo.id}:${customerId}:`, promo.perCustomerLimit, meta); if (!c) return 'Bạn đã dùng hết lượt của mã này.'; taken.push(c) }
    if (promo.totalLimit) { const tt = await takeSlot(`t:${promo.id}:`, promo.totalLimit, meta); if (!tt) return 'Mã đã hết lượt sử dụng.'; taken.push(tt) }
    return null
  }
  let error = await attempt()
  if (error && error !== 'Mã đã được áp dụng cho báo giá này.') {
    await releaseSlots(taken.splice(0))
    if (await reclaimStale(promo.id)) error = await attempt()
  }
  if (error) { await releaseSlots(taken); throw new APIError(error, 409) }
  return taken
}

async function applyCode(quoteCode: string, rawCode: string, by: 'staff' | 'customer', owner?: string) {
  const code = normalizeCode(rawCode)
  if (!code) throw new APIError('Bạn nhập mã ưu đãi.', 400)
  const now = Date.now()
  const quote = await openQuote(quoteCode, owner)
  const customerId = planningRef(quote.customer)
  const hit = await findCode(code)
  if (!hit) throw new APIError(WRONG_CODE, 404)
  const { promo, codeDoc } = hit
  const payload = await getPayloadClient()
  const [{ customers, services }, redemptions, seg] = await Promise.all([
    loadCustomerFacts(now), rows('growth-redemptions'),
    promo.target === 'segment' && promo.segment ? payload.findByID({ collection: 'growth-segments', id: promo.segment, overrideAccess: true, depth: 0 }).catch(() => null) : Promise.resolve(null),
  ])
  const customer = customers.find(c => c.id === customerId)
  if (!customer) throw new APIError('Tài khoản khách không hợp lệ.', 400)
  const live = redemptions.filter(r => String(r.promotion) === promo.id && r.status !== 'released')
  const existing = applied(quote)
  const gross = Number(quote.grossTotal ?? quote.total) || 0
  const grossDeposit = Number(quote.grossDeposit ?? quote.depositAmount) || 0
  const remaining = Number(quote.total) || 0
  const service = services.find(s => String(s.id) === planningRef(quote.service))
  const verdict = evaluatePromotion(promo, {
    now, customer, segment: seg ? segmentOf(seg) : null, gross, remaining, service: String(service?.code ?? ''), existing,
    usage: { total: 0, byCustomer: 0 }, codeOwner: codeDoc?.customer ? String(codeDoc.customer) : null,
    codeUsed: Boolean(codeDoc && live.some(r => String(r.codeId) === String(codeDoc.id))),
  })
  if (!verdict.ok) throw new APIError(verdict.reason, 400)
  const locks = await reserve(promo, customerId, String(quote.id), codeDoc)
  try {
    const redemption = await payload.create({
      collection: 'growth-redemptions', overrideAccess: true, depth: 0,
      data: { promotion: promo.id, code, codeId: codeDoc ? String(codeDoc.id) : null, customer: customerId, quote: String(quote.id), quoteCode: String(quote.code), amount: verdict.discount, gross, status: 'applied', referrer: promo.referrer, at: new Date(now).toISOString(), by, locks },
    })
    const next = [...existing, { promotion: promo.id, code, name: promo.name, amount: verdict.discount, stackable: promo.stackable, redemption: String(redemption.id) }]
    const discount = next.reduce((a, p) => a + p.amount, 0)
    await payload.update({ collection: 'quotes', id: String(quote.id), overrideAccess: true, depth: 0, data: { promotions: next, discount, grossTotal: gross, grossDeposit, ...quoteAmounts(gross, grossDeposit, discount) } })
    return { discount: verdict.discount, total: gross - discount, name: promo.name }
  } catch (e) { await releaseSlots(locks); throw e }
}

async function removeCode(quoteCode: string, promotion: string, owner?: string) {
  const quote = await openQuote(quoteCode, owner)
  const existing = applied(quote)
  const gone = existing.find(p => p.promotion === promotion)
  if (!gone) throw new APIError('Ưu đãi không còn trên báo giá.', 404)
  const payload = await getPayloadClient()
  const r = await payload.findByID({ collection: 'growth-redemptions', id: gone.redemption, overrideAccess: true, depth: 0 }).catch(() => null)
  if (r) {
    await releaseSlots(Array.isArray(r.locks) ? r.locks as string[] : [])
    await payload.update({ collection: 'growth-redemptions', id: String(r.id), overrideAccess: true, depth: 0, data: { status: 'released', releasedAt: new Date().toISOString(), releaseReason: 'removed' } })
  }
  const next = existing.filter(p => p.promotion !== promotion)
  const gross = Number(quote.grossTotal ?? quote.total) || 0, grossDeposit = Number(quote.grossDeposit ?? quote.depositAmount) || 0
  const discount = next.reduce((a, p) => a + p.amount, 0)
  await payload.update({ collection: 'quotes', id: String(quote.id), overrideAccess: true, depth: 0, data: { promotions: next, discount, ...quoteAmounts(gross, grossDeposit, discount) } })
}

/** Staff: apply a code on a customer's open quote (Báo giá). */
export async function applyQuotePromotion(quoteCode: string, code: string): Promise<R<{ discount: number; total: number; name: string }>> {
  try { await staff('growth.manage', 'work.manage'); return { ok: true, ...(await applyCode(quoteCode, code, 'staff')) } } catch (e) { return fail(e) }
}
export async function removeQuotePromotion(quoteCode: string, promotion: string): Promise<R> {
  try { await staff('growth.manage', 'work.manage'); await removeCode(quoteCode, promotion); return { ok: true } } catch (e) { return fail(e) }
}

// Customers guessing codes: at most 8 failed tries per 15 minutes per account (per server instance).
const tries = new Map<string, { n: number; until: number }>()
export async function applyMyQuoteCode(quoteCode: string, code: string): Promise<R<{ discount: number; total: number; name: string }>> {
  try {
    const user = await customer()
    const key = String(user.id), now = Date.now(), slot = tries.get(key)
    if (slot && slot.until > now && slot.n >= 8) return { ok: false, error: 'Bạn nhập sai quá nhiều lần. Thử lại sau 15 phút hoặc nhắn Studio nhé.' }
    try { return { ok: true, ...(await applyCode(quoteCode, code, 'customer', key)) } } catch (e) {
      if (e instanceof Error && e.message === WRONG_CODE) {
        const s = slot && slot.until > now ? slot : { n: 0, until: now + 15 * 60_000 }
        tries.set(key, { ...s, n: s.n + 1 })
      }
      throw e
    }
  } catch (e) { return fail(e) }
}
export async function removeMyQuoteCode(quoteCode: string, promotion: string): Promise<R> {
  try { const user = await customer(); await removeCode(quoteCode, promotion, String(user.id)); return { ok: true } } catch (e) { return fail(e) }
}
