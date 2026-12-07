// Growth module ("Tăng trưởng"): customer segments, promotions/coupons, redemption rules and growth reports.
// Pure and shared by the server actions (validation, apply) and the admin screens (preview, reports).
import type { HealthLevel } from './client-health'

export const DAY = 86_400_000
const VN_OFFSET = 7 * 3_600_000 // Asia/Saigon is UTC+7 all year (no DST).

// ── Dates (dd/mm/yyyy, Asia/Saigon) ─────────────────────────────────────────
/** "dd/mm/yyyy" → epoch ms at the start (or end) of that day in Asia/Saigon; null when blank, NaN when invalid. */
export function parseViDate(text: string | null | undefined, end = false): number | null {
  const s = String(text ?? '').trim()
  if (!s) return null
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (!m) return NaN
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const utc = Date.UTC(y, mo - 1, d)
  const back = new Date(utc)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN
  return utc - VN_OFFSET + (end ? DAY - 1 : 0)
}
/** epoch ms → "dd/mm/yyyy" on the Asia/Saigon calendar. */
export function formatViDate(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return ''
  const d = new Date(ms + VN_OFFSET)
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
}
/** "yyyy-mm" month key on the Asia/Saigon calendar. */
export const monthKey = (ms: number) => { const d = new Date(ms + VN_OFFSET); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}` }
const monthIndex = (key: string) => { const [y, m] = key.split('-').map(Number); return y * 12 + (m - 1) }
export const monthLabel = (key: string) => { const [y, m] = key.split('-'); return `${m}/${y}` }

// ── Customers and segments ──────────────────────────────────────────────────
export type CustomerFacts = {
  id: string; name: string; email: string; tags: string[]; plan: string | null; services: string[]
  health: HealthLevel; spend: number; orders: number; firstOrderAt: number | null; lastOrderAt: number | null; createdAt: number
}
export type BuyerKind = 'any' | 'new' | 'once' | 'returning'
export const BUYER_LABEL: Record<BuyerKind, string> = { any: 'Tất cả', new: 'Chưa có đơn', once: 'Mới mua 1 lần', returning: 'Quay lại (≥ 2 đơn)' }
export type SegmentRules = {
  tags: string[]; plans: string[]; services: string[]; health: HealthLevel[]
  minSpend: number | null; maxSpend: number | null
  lastOrderWithinDays: number | null; lastOrderOlderThanDays: number | null; buyer: BuyerKind
}
export type Segment = {
  id: string; name: string; description: string; kind: 'rules' | 'manual'; rules: SegmentRules; customers: string[]
  archived: boolean; createdAt: number; updatedAt: number
}
export const EMPTY_RULES: SegmentRules = { tags: [], plans: [], services: [], health: [], minSpend: null, maxSpend: null, lastOrderWithinDays: null, lastOrderOlderThanDays: null, buyer: 'any' }

const anyOf = (wanted: string[], have: string[]) => !wanted.length || wanted.some(w => have.includes(w))
export function matchesRules(r: SegmentRules, c: CustomerFacts, now: number): boolean {
  if (!anyOf(r.tags.map(t => t.toLocaleLowerCase('vi')), c.tags.map(t => t.toLocaleLowerCase('vi')))) return false
  if (!anyOf(r.plans, c.plan ? [c.plan] : [])) return false
  if (!anyOf(r.services, c.services)) return false
  if (r.health.length && !r.health.includes(c.health)) return false
  if (r.minSpend !== null && c.spend < r.minSpend) return false
  if (r.maxSpend !== null && c.spend > r.maxSpend) return false
  if (r.lastOrderWithinDays !== null && (c.lastOrderAt === null || now - c.lastOrderAt > r.lastOrderWithinDays * DAY)) return false
  if (r.lastOrderOlderThanDays !== null && (c.lastOrderAt === null || now - c.lastOrderAt < r.lastOrderOlderThanDays * DAY)) return false
  if (r.buyer === 'new' && c.orders !== 0) return false
  if (r.buyer === 'once' && c.orders !== 1) return false
  if (r.buyer === 'returning' && c.orders < 2) return false
  return true
}
export const inSegment = (s: Pick<Segment, 'kind' | 'rules' | 'customers'>, c: CustomerFacts, now: number) =>
  s.kind === 'manual' ? s.customers.includes(c.id) : matchesRules(s.rules, c, now)
export const segmentMembers = (s: Pick<Segment, 'kind' | 'rules' | 'customers'>, customers: CustomerFacts[], now: number) => customers.filter(c => inSegment(s, c, now))

export function describeRules(r: SegmentRules): string[] {
  const out: string[] = []
  if (r.tags.length) out.push(`Nhãn: ${r.tags.join(', ')}`)
  if (r.plans.length) out.push(`Gói tháng: ${r.plans.join(', ')}`)
  if (r.services.length) out.push(`Đã đặt: ${r.services.join(', ')}`)
  if (r.health.length) out.push(`Sức khỏe: ${r.health.map(h => ({ ok: 'Ổn', watch: 'Theo dõi', risk: 'Rủi ro' })[h]).join(', ')}`)
  if (r.minSpend !== null) out.push(`Chi tiêu ≥ ${r.minSpend.toLocaleString('vi-VN')}đ`)
  if (r.maxSpend !== null) out.push(`Chi tiêu ≤ ${r.maxSpend.toLocaleString('vi-VN')}đ`)
  if (r.lastOrderWithinDays !== null) out.push(`Đặt gần nhất trong ${r.lastOrderWithinDays} ngày`)
  if (r.lastOrderOlderThanDays !== null) out.push(`Không đặt từ ${r.lastOrderOlderThanDays} ngày`)
  if (r.buyer !== 'any') out.push(BUYER_LABEL[r.buyer])
  return out.length ? out : ['Tất cả khách hàng']
}

const num = (v: unknown): number | null => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : NaN }
const strList = (v: unknown, max = 50) => Array.isArray(v) ? [...new Set(v.map(x => String(x).trim()).filter(Boolean))].slice(0, max) : []
type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export function normalizeSegment(raw: Record<string, unknown>): Result<Omit<Segment, 'id' | 'createdAt' | 'updatedAt' | 'archived'>> {
  const name = String(raw.name ?? '').trim()
  if (name.length < 2 || name.length > 80) return { ok: false, error: 'Tên nhóm cần 2–80 ký tự.' }
  const kind = raw.kind === 'manual' ? 'manual' : 'rules'
  const r = (raw.rules && typeof raw.rules === 'object' ? raw.rules : {}) as Record<string, unknown>
  const nums = { minSpend: num(r.minSpend), maxSpend: num(r.maxSpend), lastOrderWithinDays: num(r.lastOrderWithinDays), lastOrderOlderThanDays: num(r.lastOrderOlderThanDays) }
  if (Object.values(nums).some(n => n !== null && (Number.isNaN(n) || n < 0))) return { ok: false, error: 'Số tiền và số ngày phải là số không âm.' }
  if (nums.minSpend !== null && nums.maxSpend !== null && nums.minSpend > nums.maxSpend) return { ok: false, error: 'Chi tiêu tối thiểu đang lớn hơn tối đa.' }
  const buyer = (['new', 'once', 'returning'] as const).find(b => b === r.buyer) ?? 'any'
  const health = strList(r.health).filter((h): h is HealthLevel => h === 'ok' || h === 'watch' || h === 'risk')
  const customers = strList(raw.customers, 5000)
  if (kind === 'manual' && !customers.length) return { ok: false, error: 'Nhóm thủ công cần ít nhất một khách.' }
  return {
    ok: true, value: {
      name, description: String(raw.description ?? '').trim().slice(0, 300), kind,
      rules: { tags: strList(r.tags), plans: strList(r.plans), services: strList(r.services), health, buyer, ...nums } as SegmentRules,
      customers: kind === 'manual' ? customers : [],
    },
  }
}

// ── Promotions ──────────────────────────────────────────────────────────────
export type PromoKind = 'code' | 'first_order' | 'referral'
export const PROMO_KIND_LABEL: Record<PromoKind, string> = { code: 'Mã ưu đãi', first_order: 'Ưu đãi đơn đầu', referral: 'Giới thiệu bạn' }
export type PromoStatus = 'draft' | 'active' | 'paused'
export type PromoState = PromoStatus | 'scheduled' | 'expired'
export const PROMO_STATE_LABEL: Record<PromoState, string> = { draft: 'Nháp', active: 'Đang chạy', paused: 'Tạm dừng', scheduled: 'Chờ bắt đầu', expired: 'Hết hạn' }
export const PROMO_STATE_TONE = { draft: 'neutral', active: 'ok', paused: 'warn', scheduled: 'info', expired: 'neutral' } as const
export type Promotion = {
  id: string; name: string; kind: PromoKind; discountType: 'percent' | 'fixed'; value: number; maxDiscount: number | null
  minOrder: number; services: string[]; target: 'all' | 'segment' | 'customers'; segment: string | null; customers: string[]
  startsAt: number | null; endsAt: number | null; totalLimit: number | null; perCustomerLimit: number | null
  codeMode: 'shared' | 'unique'; code: string; stackable: boolean; status: PromoStatus
  referrer: string | null; referrerReward: string; note: string; createdAt: number; updatedAt: number
}
export const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,31}$/
export const normalizeCode = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '')

export function promoState(p: Pick<Promotion, 'status' | 'startsAt' | 'endsAt'>, now: number): PromoState {
  if (p.status !== 'active') return p.status
  if (p.endsAt !== null && now > p.endsAt) return 'expired'
  if (p.startsAt !== null && now < p.startsAt) return 'scheduled'
  return 'active'
}
export function discountLabel(p: Pick<Promotion, 'discountType' | 'value' | 'maxDiscount'>) {
  return p.discountType === 'percent' ? `Giảm ${p.value}%${p.maxDiscount ? ` (tối đa ${p.maxDiscount.toLocaleString('vi-VN')}đ)` : ''}` : `Giảm ${p.value.toLocaleString('vi-VN')}đ`
}

/** Validates an editor payload. Dates come in as dd/mm/yyyy (Asia/Saigon). */
export function normalizePromotion(raw: Record<string, unknown>): Result<Omit<Promotion, 'id' | 'createdAt' | 'updatedAt'>> {
  const name = String(raw.name ?? '').trim()
  if (name.length < 2 || name.length > 120) return { ok: false, error: 'Tên chương trình cần 2–120 ký tự.' }
  const kind = (['first_order', 'referral'] as const).find(k => k === raw.kind) ?? 'code'
  const discountType = raw.discountType === 'fixed' ? 'fixed' : 'percent'
  const value = num(raw.value)
  if (value === null || Number.isNaN(value) || value <= 0) return { ok: false, error: 'Mức giảm phải lớn hơn 0.' }
  if (discountType === 'percent' && value > 100) return { ok: false, error: 'Giảm theo % tối đa 100%.' }
  if (discountType === 'fixed' && (!Number.isInteger(value) || value > 1_000_000_000)) return { ok: false, error: 'Số tiền giảm phải là số nguyên VND hợp lệ.' }
  const maxDiscount = discountType === 'percent' ? num(raw.maxDiscount) : null
  const minOrder = num(raw.minOrder) ?? 0
  const totalLimit = num(raw.totalLimit), perCustomerLimit = num(raw.perCustomerLimit)
  for (const [n, label] of [[maxDiscount, 'Mức giảm tối đa'], [minOrder, 'Đơn tối thiểu']] as const) if (n !== null && (Number.isNaN(n) || n < 0)) return { ok: false, error: `${label} phải là số không âm.` }
  for (const [n, label] of [[totalLimit, 'Tổng lượt dùng'], [perCustomerLimit, 'Lượt dùng mỗi khách']] as const) if (n !== null && (Number.isNaN(n) || !Number.isInteger(n) || n < 1 || n > 100_000)) return { ok: false, error: `${label} phải là số nguyên từ 1.` }
  const startsAt = parseViDate(raw.startsAt as string), endsAt = parseViDate(raw.endsAt as string, true)
  if (Number.isNaN(startsAt) || Number.isNaN(endsAt)) return { ok: false, error: 'Ngày cần đúng dạng dd/mm/yyyy.' }
  if (startsAt !== null && endsAt !== null && endsAt < startsAt) return { ok: false, error: 'Ngày kết thúc đang trước ngày bắt đầu.' }
  const target = kind === 'referral' ? 'all' : (['segment', 'customers'] as const).find(t => t === raw.target) ?? 'all'
  const segment = target === 'segment' ? String(raw.segment ?? '').trim() || null : null
  if (target === 'segment' && !segment) return { ok: false, error: 'Bạn chọn nhóm khách áp dụng.' }
  const customers = target === 'customers' ? strList(raw.customers, 5000) : []
  if (target === 'customers' && !customers.length) return { ok: false, error: 'Bạn chọn ít nhất một khách áp dụng.' }
  const codeMode = kind === 'referral' ? 'shared' : raw.codeMode === 'unique' ? 'unique' : 'shared'
  const code = codeMode === 'shared' ? normalizeCode(raw.code) : ''
  if (codeMode === 'shared' && !CODE_RE.test(code)) return { ok: false, error: 'Mã dùng chung gồm 3–32 ký tự chữ in hoa, số hoặc dấu gạch ngang.' }
  const referrer = kind === 'referral' ? String(raw.referrer ?? '').trim() || null : null
  if (kind === 'referral' && !referrer) return { ok: false, error: 'Chương trình giới thiệu cần chọn khách giới thiệu.' }
  const status = (['active', 'paused'] as const).find(s => s === raw.status) ?? 'draft'
  return {
    ok: true, value: {
      name, kind, discountType, value, maxDiscount: maxDiscount || null, minOrder, services: strList(raw.services), target, segment, customers,
      startsAt, endsAt, totalLimit, perCustomerLimit: kind === 'first_order' || kind === 'referral' ? 1 : perCustomerLimit,
      codeMode, code, stackable: raw.stackable === true, status, referrer,
      referrerReward: kind === 'referral' ? String(raw.referrerReward ?? '').trim().slice(0, 200) : '', note: String(raw.note ?? '').trim().slice(0, 500),
    },
  }
}

/** Discount in whole VND for an amount, never above the amount. */
export function discountFor(p: Pick<Promotion, 'discountType' | 'value' | 'maxDiscount'>, amount: number): number {
  if (!(amount > 0)) return 0
  const raw = p.discountType === 'percent' ? Math.round(amount * p.value / 100) : Math.round(p.value)
  return Math.max(0, Math.min(amount, p.maxDiscount ? Math.min(raw, p.maxDiscount) : raw))
}

export type AppliedPromo = { promotion: string; code: string; name: string; amount: number; stackable: boolean; redemption: string }
export type ApplyContext = {
  now: number; customer: CustomerFacts; segment: Segment | null
  gross: number; remaining: number; service: string
  existing: Pick<AppliedPromo, 'promotion' | 'stackable'>[]
  usage: { total: number; byCustomer: number }
  codeOwner?: string | null; codeUsed?: boolean
}
export type Evaluation = { ok: true; discount: number } | { ok: false; reason: string }

/** Every rule a code must pass before it touches a quote. Limits here are advisory; the server reserves slots atomically. */
export function evaluatePromotion(p: Promotion, ctx: ApplyContext): Evaluation {
  const state = promoState(p, ctx.now)
  if (state === 'draft' || state === 'paused') return { ok: false, reason: 'Mã chưa được kích hoạt.' }
  if (state === 'scheduled') return { ok: false, reason: `Mã áp dụng từ ${formatViDate(p.startsAt)}.` }
  if (state === 'expired') return { ok: false, reason: 'Mã đã hết hạn.' }
  if (ctx.codeOwner && ctx.codeOwner !== ctx.customer.id) return { ok: false, reason: 'Mã này dành cho khách khác.' }
  if (ctx.codeUsed) return { ok: false, reason: 'Mã này đã được dùng.' }
  if (p.target === 'customers' && !p.customers.includes(ctx.customer.id)) return { ok: false, reason: 'Mã không áp dụng cho tài khoản này.' }
  if (p.target === 'segment' && (!ctx.segment || ctx.segment.archived || !inSegment(ctx.segment, ctx.customer, ctx.now))) return { ok: false, reason: 'Mã không áp dụng cho tài khoản này.' }
  if ((p.kind === 'first_order' || p.kind === 'referral') && ctx.customer.orders > 0) return { ok: false, reason: 'Mã chỉ dành cho đơn đầu tiên.' }
  if (p.kind === 'referral' && p.referrer === ctx.customer.id) return { ok: false, reason: 'Bạn không thể dùng mã giới thiệu của chính mình.' }
  if (p.services.length && !p.services.includes(ctx.service)) return { ok: false, reason: 'Mã không áp dụng cho dịch vụ này.' }
  if (ctx.gross < p.minOrder) return { ok: false, reason: `Đơn tối thiểu ${p.minOrder.toLocaleString('vi-VN')}đ để dùng mã.` }
  if (ctx.existing.some(e => e.promotion === p.id)) return { ok: false, reason: 'Mã đã được áp dụng cho báo giá này.' }
  if (ctx.existing.length && (!p.stackable || ctx.existing.some(e => !e.stackable))) return { ok: false, reason: 'Mã không dùng chung được với ưu đãi đang áp dụng.' }
  if (p.totalLimit !== null && ctx.usage.total >= p.totalLimit) return { ok: false, reason: 'Mã đã hết lượt sử dụng.' }
  if (p.perCustomerLimit !== null && ctx.usage.byCustomer >= p.perCustomerLimit) return { ok: false, reason: 'Bạn đã dùng hết lượt của mã này.' }
  const discount = discountFor(p, ctx.remaining)
  if (discount <= 0) return { ok: false, reason: 'Báo giá không còn số tiền để giảm.' }
  return { ok: true, discount }
}

/** New quote amounts after discounts. The deposit keeps its original share of the total (100% stays 100%). */
export function quoteAmounts(gross: number, grossDeposit: number, discount: number) {
  const total = Math.max(0, gross - Math.max(0, discount))
  const depositAmount = grossDeposit >= gross ? total : gross > 0 ? Math.min(total, Math.round(grossDeposit * total / gross)) : 0
  return { total, depositAmount }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Unique bulk codes "PREFIX-XXXXXX" without ambiguous characters (0/O, 1/I). */
export function generateCodes(prefix: string, count: number, existing: Set<string>, random: () => number = Math.random): string[] {
  const head = normalizeCode(prefix).replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'UD'
  const out: string[] = []
  const seen = new Set(existing)
  let guard = 0
  while (out.length < count && guard++ < count * 50) {
    let tail = ''
    for (let i = 0; i < 6; i++) tail += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]
    const code = `${head}-${tail}`
    if (!seen.has(code)) { seen.add(code); out.push(code) }
  }
  return out
}

/** "Gửi ưu đãi": an editable draft only — the studio copies it or pastes it into the chat themselves. */
export function offerDraft(p: Pick<Promotion, 'name' | 'kind' | 'discountType' | 'value' | 'maxDiscount' | 'minOrder' | 'endsAt'>, opts: { customerName?: string; code?: string } = {}) {
  const hi = opts.customerName ? `Chào ${opts.customerName},` : 'Chào bạn,'
  const what = p.kind === 'referral' ? `Bạn được bạn bè giới thiệu nên Studio tặng ưu đãi “${p.name}” cho đơn đầu tiên` : p.kind === 'first_order' ? `Studio tặng bạn ưu đãi “${p.name}” cho đơn đầu tiên` : `Studio gửi bạn ưu đãi “${p.name}”`
  const lines = [
    hi, '',
    `${what}: ${discountLabel(p).toLocaleLowerCase('vi')}${p.minOrder ? ` cho đơn từ ${p.minOrder.toLocaleString('vi-VN')}đ` : ''}.`,
    opts.code ? `Mã của bạn: ${opts.code}` : '',
    p.endsAt ? `Ưu đãi dùng đến hết ngày ${formatViDate(p.endsAt)}.` : '',
    'Bạn nhập mã ở bước xem báo giá trước khi thanh toán cọc, hoặc nhắn Studio để được áp dụng giúp nhé.',
  ]
  return lines.filter((l, i) => l !== '' || i === 1).join('\n')
}

// ── Redemptions and reports ─────────────────────────────────────────────────
export type Redemption = {
  id: string; promotion: string; code: string; customer: string; quote: string; quoteCode: string
  amount: number; gross: number; status: 'applied' | 'released'; referrer: string | null; at: number; by: 'staff' | 'customer'
}
export type GrowthOrder = { id: string; code: string; customer: string; quote: string; total: number; paid: number; status: string; createdAt: number }
export type GrowthQuote = { id: string; status: string; expiresAt: number | null; order: string | null }
export type GrowthFacts = {
  generatedAt: number; customers: CustomerFacts[]; segments: Segment[]; promotions: Promotion[]
  redemptions: Redemption[]; orders: GrowthOrder[]; quotes: GrowthQuote[]
}
export type RedemptionState = 'pending' | 'used' | 'released'
export const REDEMPTION_LABEL: Record<RedemptionState, string> = { pending: 'Đang giữ trên báo giá', used: 'Đã thành đơn', released: 'Đã nhả' }

/** pending: on an open quote; used: an order exists; released: removed, or the quote expired/was rejected without an order. */
export function redemptionState(r: Redemption, quotes: Map<string, GrowthQuote>, orderByQuote: Map<string, GrowthOrder>, now: number): RedemptionState {
  if (r.status === 'released') return 'released'
  const order = orderByQuote.get(r.quote)
  if (order && order.status !== 'canceled') return 'used'
  if (order) return 'released'
  const q = quotes.get(r.quote)
  if (!q) return 'released'
  if (q.status === 'rejected' || q.status === 'expired' || (q.status === 'sent' && q.expiresAt !== null && q.expiresAt <= now)) return 'released'
  return 'pending'
}

export type GrowthPeriod = 30 | 90 | 365 | 0
export const GROWTH_PERIODS: { id: GrowthPeriod; label: string }[] = [{ id: 30, label: '30 ngày' }, { id: 90, label: '90 ngày' }, { id: 365, label: '12 tháng' }, { id: 0, label: 'Tất cả' }]
export type ProgramRow = {
  id: string; name: string; kind: PromoKind; state: PromoState; redemptions: number; used: number; pending: number
  discount: number; revenue: number; newCustomers: number; roi: number | null
}
export type SegmentRow = { id: string; name: string; members: number; buyers: number; orders: number; revenue: number; redemptions: number; avgOrder: number | null }
export type CohortRow = { month: string; customers: number; retention: (number | null)[] }
export type GrowthReport = {
  period: GrowthPeriod; from: number | null
  kpi: { redemptions: number; used: number; pending: number; discount: number; revenue: number; newCustomers: number; newViaPromo: number; activeCustomers: number; repeatCustomers: number; repeatRate: number | null; roi: number | null }
  programs: ProgramRow[]; segments: SegmentRow[]; cohorts: CohortRow[]
}

export function growthReport(f: GrowthFacts, period: GrowthPeriod, now = f.generatedAt): GrowthReport {
  const from = period ? now - period * DAY : null
  const inP = (t: number) => from === null || t >= from
  const live = f.orders.filter(o => o.status !== 'canceled')
  const orderByQuote = new Map(f.orders.filter(o => o.quote).map(o => [o.quote, o]))
  const quotes = new Map(f.quotes.map(q => [q.id, q]))
  const firstOrder = new Map<string, GrowthOrder>()
  for (const o of live.slice().sort((a, b) => a.createdAt - b.createdAt)) if (!firstOrder.has(o.customer)) firstOrder.set(o.customer, o)
  const states = f.redemptions.map(r => ({ r, s: redemptionState(r, quotes, orderByQuote, now) }))
  const period$ = states.filter(x => inP(x.r.at) && x.s !== 'released')
  const usedOrder = (r: Redemption) => orderByQuote.get(r.quote)
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  // Revenue influenced counts each order once even when several codes stacked on its quote.
  const revenueOf = (xs: typeof states) => sum([...new Map(xs.filter(x => x.s === 'used').map(x => [x.r.quote, usedOrder(x.r)!.paid])).values()])
  const isFirst = (r: Redemption) => { const o = usedOrder(r); return Boolean(o && firstOrder.get(o.customer)?.id === o.id) }

  const newInPeriod = [...firstOrder.values()].filter(o => inP(o.createdAt))
  const promoQuotes = new Set(states.filter(x => x.s === 'used').map(x => x.r.quote))
  const activeCustomers = new Set(live.filter(o => inP(o.createdAt)).map(o => o.customer))
  const countByCustomer = new Map<string, number>()
  for (const o of live) countByCustomer.set(o.customer, (countByCustomer.get(o.customer) ?? 0) + 1)
  const repeatCustomers = [...activeCustomers].filter(c => (countByCustomer.get(c) ?? 0) >= 2).length
  const used = period$.filter(x => x.s === 'used'), discount = sum(used.map(x => x.r.amount)), revenue = revenueOf(period$)

  const programs: ProgramRow[] = f.promotions.map(p => {
    const mine = period$.filter(x => x.r.promotion === p.id)
    const u = mine.filter(x => x.s === 'used'), d = sum(u.map(x => x.r.amount)), rev = revenueOf(mine)
    return { id: p.id, name: p.name, kind: p.kind, state: promoState(p, now), redemptions: mine.length, used: u.length, pending: mine.length - u.length, discount: d, revenue: rev, newCustomers: u.filter(x => isFirst(x.r)).length, roi: d ? Math.round(((rev - d) / d) * 100) / 100 : null }
  })
  const segments: SegmentRow[] = f.segments.filter(s => !s.archived).map(s => {
    const members = new Set(segmentMembers(s, f.customers, now).map(c => c.id))
    const orders = live.filter(o => members.has(o.customer) && inP(o.createdAt))
    const rev = sum(orders.map(o => o.paid))
    return { id: s.id, name: s.name, members: members.size, buyers: new Set(orders.map(o => o.customer)).size, orders: orders.length, revenue: rev, redemptions: period$.filter(x => members.has(x.r.customer)).length, avgOrder: orders.length ? Math.round(rev / orders.length) : null }
  })
  return {
    period, from,
    kpi: {
      redemptions: period$.length, used: used.length, pending: period$.length - used.length, discount, revenue,
      newCustomers: newInPeriod.length, newViaPromo: newInPeriod.filter(o => promoQuotes.has(o.quote)).length,
      activeCustomers: activeCustomers.size, repeatCustomers, repeatRate: activeCustomers.size ? Math.round(repeatCustomers / activeCustomers.size * 100) : null,
      roi: discount ? Math.round(((revenue - discount) / discount) * 100) / 100 : null,
    },
    programs, segments, cohorts: cohortRetention(live, now),
  }
}

/** Share of each first-order-month cohort that ordered again in month +k (k = 0..5). Month 0 is always 100%. */
export function cohortRetention(orders: Pick<GrowthOrder, 'customer' | 'createdAt' | 'status'>[], now: number, months = 6): CohortRow[] {
  const live = orders.filter(o => o.status !== 'canceled')
  const byCustomer = new Map<string, Set<number>>()
  for (const o of live) { const s = byCustomer.get(o.customer) ?? new Set<number>(); s.add(monthIndex(monthKey(o.createdAt))); byCustomer.set(o.customer, s) }
  const nowIdx = monthIndex(monthKey(now))
  const cohorts = new Map<number, Set<number>[]>()
  for (const set of byCustomer.values()) { const first = Math.min(...set); cohorts.set(first, [...(cohorts.get(first) ?? []), set]) }
  return [...cohorts.entries()].sort((a, b) => b[0] - a[0]).slice(0, months).map(([first, members]) => ({
    month: `${Math.floor(first / 12)}-${String(first % 12 + 1).padStart(2, '0')}`,
    customers: members.length,
    retention: Array.from({ length: months }, (_, k) => first + k > nowIdx ? null : Math.round(members.filter(s => s.has(first + k)).length / members.length * 100)),
  }))
}

export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => { const s = v === null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\n')
}
export function reportCsv(r: GrowthReport): string {
  const k = r.kpi
  return toCsv([
    ['Chỉ số', 'Giá trị'],
    ['Lượt dùng mã', k.redemptions], ['Đã thành đơn', k.used], ['Đang giữ trên báo giá', k.pending], ['Tiền đã giảm (VND)', k.discount],
    ['Doanh thu có ưu đãi (VND)', k.revenue], ['Khách mới', k.newCustomers], ['Khách mới nhờ ưu đãi', k.newViaPromo], ['Tỷ lệ quay lại (%)', k.repeatRate], ['ROI', k.roi],
    [],
    ['Chương trình', 'Loại', 'Trạng thái', 'Lượt dùng', 'Thành đơn', 'Tiền giảm (VND)', 'Doanh thu (VND)', 'Khách mới', 'ROI'],
    ...r.programs.map(p => [p.name, PROMO_KIND_LABEL[p.kind], PROMO_STATE_LABEL[p.state], p.redemptions, p.used, p.discount, p.revenue, p.newCustomers, p.roi]),
    [],
    ['Nhóm khách', 'Thành viên', 'Khách mua', 'Đơn', 'Doanh thu (VND)', 'Lượt dùng mã', 'Giá trị đơn TB (VND)'],
    ...r.segments.map(s => [s.name, s.members, s.buyers, s.orders, s.revenue, s.redemptions, s.avgOrder]),
    [],
    ['Nhóm theo tháng đơn đầu', 'Số khách', ...Array.from({ length: 6 }, (_, i) => `Tháng +${i} (%)`)],
    ...r.cohorts.map(c => [monthLabel(c.month), c.customers, ...c.retention]),
  ])
}
