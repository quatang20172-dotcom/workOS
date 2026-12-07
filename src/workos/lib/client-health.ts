// Client health (research #5): a 0–100 score per customer → Ổn / Theo dõi / Rủi ro, with the reasons.
// Pure; the server action gathers the facts from existing collections (orders, payments, review-rounds).

export type HealthOrder = { customer: string; code: string; status: string; createdAt: number; completedAt: number | null; rating: number | null; ratedAt: number | null }
export type HealthPayment = { customer: string; kind: string; status: string; createdAt: number; paidAt: number | null; expiresAt: number | null }
export type HealthRound = { customer: string; status: string; createdAt: number; decidedAt: number | null }
export type HealthCustomer = { id: string; name: string }
export type ClientHealthFacts = { generatedAt: number; customers: HealthCustomer[]; orders: HealthOrder[]; payments: HealthPayment[]; rounds: HealthRound[] }

export type HealthLevel = 'ok' | 'watch' | 'risk'
export const HEALTH_LABEL: Record<HealthLevel, string> = { ok: 'Ổn', watch: 'Theo dõi', risk: 'Rủi ro' }
export const HEALTH_TONE = { ok: 'ok', watch: 'warn', risk: 'danger' } as const
export type HealthReason = { text: string; points: number }
export type ClientHealth = {
  customer: string; name: string; score: number; level: HealthLevel; reasons: HealthReason[]
  orders: number; lastOrderAt: number | null; cadenceDays: number | null; daysSinceLast: number | null
  reorderDue: boolean; openOrders: number
}

const DAY = 86_400_000
const median = (xs: number[]) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const days = (ms: number) => Math.round(ms / DAY)
const OPEN = new Set(['awaiting_deposit', 'active', 'awaiting_final'])

/** Thresholds are deliberately simple and listed as reasons, so staff can see why a customer is flagged. */
export function clientHealth(customer: HealthCustomer, facts: Pick<ClientHealthFacts, 'orders' | 'payments' | 'rounds'>, now = Date.now()): ClientHealth {
  const orders = facts.orders.filter(o => o.customer === customer.id && o.status !== 'canceled').sort((a, b) => a.createdAt - b.createdAt)
  const payments = facts.payments.filter(p => p.customer === customer.id)
  const rounds = facts.rounds.filter(r => r.customer === customer.id)
  const reasons: HealthReason[] = []
  const add = (points: number, text: string) => { if (points > 0) reasons.push({ points, text }) }

  // 1. Order cadence: time since the last order vs this customer's usual gap (or 60 days for a one-off customer).
  const last = orders.at(-1)?.createdAt ?? null
  const gaps = orders.slice(1).map((o, i) => o.createdAt - orders[i].createdAt)
  const cadence = median(gaps)
  const since = last === null ? null : now - last
  const openOrders = orders.filter(o => OPEN.has(o.status)).length
  const expected = cadence ?? 60 * DAY
  const reorderDue = since !== null && openOrders === 0 && orders.some(o => o.status === 'completed') && since > Math.max(expected * 1.2, 21 * DAY)
  if (reorderDue && since !== null) add(since > expected * 2 ? 25 : 15, cadence ? `${days(since)} ngày chưa đặt lại (thường ${days(cadence)} ngày/lần)` : `${days(since)} ngày chưa có đơn mới`)

  // 2. Payment delay: paid late vs the request, or a request still open past its expiry / final payment waiting.
  const paidDelays = payments.filter(p => p.status === 'paid' && p.paidAt !== null && ['deposit', 'final'].includes(p.kind)).map(p => (p.paidAt as number) - p.createdAt)
  const avgDelay = paidDelays.length ? paidDelays.reduce((s, x) => s + x, 0) / paidDelays.length : null
  if (avgDelay !== null && avgDelay > 3 * DAY) add(avgDelay > 7 * DAY ? 20 : 10, `Thanh toán chậm trung bình ${days(avgDelay)} ngày`)
  const overdue = payments.filter(p => p.status !== 'paid' && ['deposit', 'final'].includes(p.kind) && p.expiresAt !== null && p.expiresAt < now)
  const waitingFinal = orders.filter(o => o.status === 'awaiting_final' && now - (o.completedAt ?? o.createdAt) > 3 * DAY)
  if (overdue.length || waitingFinal.length) add(15, `${overdue.length + waitingFinal.length} khoản thanh toán quá hạn`)

  // 3. Review response time: how long the customer takes to decide on a draft; an open review left waiting counts too.
  const decided = rounds.filter(r => r.decidedAt !== null)
  const response = median(decided.map(r => (r.decidedAt as number) - r.createdAt))
  if (response !== null && response > 3 * DAY) add(response > 7 * DAY ? 15 : 8, `Phản hồi bản nháp chậm (trung vị ${days(response)} ngày)`)
  const stale = rounds.filter(r => r.decidedAt === null && r.status === 'pending' && now - r.createdAt > 5 * DAY)
  if (stale.length) add(10, `${stale.length} bản nháp chờ khách quá 5 ngày`)

  // 4. Revision rate: share of decided drafts sent back.
  if (decided.length >= 2) {
    const rate = decided.filter(r => r.status === 'changes_requested').length / decided.length
    if (rate >= 0.5) add(rate >= 0.75 ? 15 : 8, `Tỷ lệ yêu cầu sửa ${Math.round(rate * 100)}%`)
  }

  // 5. Rating: the latest post-completion rating.
  const rated = orders.filter(o => o.rating !== null).sort((a, b) => (a.ratedAt ?? a.createdAt) - (b.ratedAt ?? b.createdAt)).at(-1)
  if (rated?.rating != null && rated.rating <= 3) add(rated.rating <= 2 ? 25 : 12, `Đánh giá gần nhất ${rated.rating}/5`)

  const score = Math.max(0, 100 - reasons.reduce((s, r) => s + r.points, 0))
  return {
    customer: customer.id, name: customer.name, score, level: score >= 70 ? 'ok' : score >= 45 ? 'watch' : 'risk',
    reasons: reasons.sort((a, b) => b.points - a.points), orders: orders.length, lastOrderAt: last, cadenceDays: cadence === null ? null : days(cadence),
    daysSinceLast: since === null ? null : days(since), reorderDue, openOrders,
  }
}

/** Health for every customer with at least one order; most at-risk first. */
export function clientHealthAll(facts: ClientHealthFacts, now = facts.generatedAt) {
  return facts.customers
    .filter(c => facts.orders.some(o => o.customer === c.id))
    .map(c => clientHealth(c, facts, now))
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, 'vi'))
}

/** Customers that need attention: anyone not "Ổn", plus healthy ones that are due to reorder. */
export const needsCare = (h: ClientHealth) => h.level !== 'ok' || h.reorderDue

/** Reorder nudge text for staff to edit and send themselves (Hark never sends it). */
export function reorderDraft(name: string, opts: { lastService?: string; daysSinceLast?: number | null } = {}) {
  const who = name.trim() || 'bạn'
  const since = opts.daysSinceLast ? ` đã ${opts.daysSinceLast} ngày kể từ lần gần nhất Studio làm${opts.lastService ? ` ${opts.lastService}` : ''} cho bạn.` : ''
  return `Chào ${who},${since} Nếu bạn sắp có chiến dịch hoặc nội dung mới, Studio có thể giữ lịch và làm tiếp theo đúng bộ nhận diện bạn đã duyệt. Bạn chỉ cần trả lời tin này hoặc đặt việc mới trong cổng khách hàng nhé.`
}
