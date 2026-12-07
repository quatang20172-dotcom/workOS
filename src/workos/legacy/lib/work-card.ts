// Pure helpers shared by the work boards (Bảng việc, Pipeline sản xuất/bán hàng) and the money lists (Đơn, Báo giá).
import type { StatusTone } from './status'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const TZ = 'Asia/Ho_Chi_Minh'

/** "1 ngày 4 giờ", "3 giờ 20 phút", "12 phút" — never decimal hours such as "28.9 giờ". */
export function spanLabel(ms: number) {
  const totalMin = Math.max(0, Math.round(Math.abs(ms) / 60_000)), d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), m = totalMin % 60
  if (d) return `${d} ngày${h ? ` ${h} giờ` : ''}`
  if (h) return `${h} giờ${m ? ` ${m} phút` : ''}`
  return `${m} phút`
}

/** Working-hour estimate (e.g. 28.9) as readable text: "28 giờ 54 phút". Hours here are working hours, so no day rollover. */
export function hoursLabel(hours: number) {
  if (!Number.isFinite(hours) || hours <= 0) return '0 giờ'
  const totalMin = Math.round(hours * 60), h = Math.floor(totalMin / 60), m = totalMin % 60
  return h ? `${h} giờ${m ? ` ${m} phút` : ''}` : `${m} phút`
}

export type Badge = { label: string; tone: StatusTone }

/** Deadline as a badge: "Trễ 3 giờ" (danger), "Còn 5 giờ" (warn, under a day), "Còn 2 ngày" (neutral). */
export function dueBadge(dueAt: number | null | undefined, now: number, done = false): Badge | null {
  if (dueAt === null || dueAt === undefined || !Number.isFinite(dueAt)) return null
  if (done) return { label: `Hạn ${shortDay(dueAt)}`, tone: 'neutral' }
  const diff = dueAt - now
  if (diff < 0) return { label: `Trễ ${spanLabel(diff)}`, tone: 'danger' }
  if (diff < DAY) return { label: `Còn ${spanLabel(diff)}`, tone: 'warn' }
  return { label: `Còn ${spanLabel(diff)}`, tone: 'neutral' }
}

export type SlaRiskLike = 'ok' | 'tight' | 'late' | 'unknown' | 'closed'
const riskBadge: Record<SlaRiskLike, Badge> = {
  ok: { label: 'SLA ổn', tone: 'ok' }, tight: { label: 'Sát hạn', tone: 'warn' }, late: { label: 'Nguy cơ trễ', tone: 'danger' },
  unknown: { label: 'SLA chưa rõ', tone: 'neutral' }, closed: { label: 'Đã kết thúc', tone: 'neutral' },
}
/** Workload SLA risk (from production planning) as a badge. */
export const slaRiskBadge = (risk: SlaRiskLike | undefined | null): Badge | null => risk && risk !== 'closed' ? riskBadge[risk] : null

/** dd/mm in Vietnam time. */
export function shortDay(t: number) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit' }).formatToParts(new Date(t))
  return `${parts.find(p => p.type === 'day')?.value}/${parts.find(p => p.type === 'month')?.value}`
}

/** Start of a yyyy-mm-dd day (or the end of it with `end`) in Vietnam time, as epoch ms; null when empty/invalid. */
export function vnDayBound(value: string, end = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const t = Date.parse(`${value}T00:00:00+07:00`)
  return Number.isFinite(t) ? t + (end ? DAY - 1 : 0) : null
}

/** Inclusive date-range filter on Vietnam calendar days; empty ends are open. */
export function inDateRange(t: number, from: string, to: string) {
  const a = vnDayBound(from), b = vnDayBound(to, true)
  return (a === null || t >= a) && (b === null || t <= b)
}

/** Quote validity for the list: "Còn 23 giờ" while open, "Hết hạn 06/12" once past, "Hạn 06/12" when already decided. */
export function quoteExpiry(expiresAt: number, now: number, status: 'sent' | 'accepted' | 'expired' | 'rejected'): Badge {
  if (status === 'sent') {
    const diff = expiresAt - now
    if (diff <= 0) return { label: `Hết hạn ${shortDay(expiresAt)}`, tone: 'neutral' }
    return { label: `Còn ${spanLabel(diff)}`, tone: diff < DAY ? 'warn' : 'neutral' }
  }
  if (status === 'expired') return { label: `Hết hạn ${shortDay(expiresAt)}`, tone: 'neutral' }
  return { label: `Hạn ${shortDay(expiresAt)}`, tone: 'neutral' }
}

type OrderMoney = { status: string; price: { total: number }; paid: number }
/** KPI totals for the orders list (canceled orders excluded from money). */
export function orderTotals(orders: OrderMoney[]) {
  const live = orders.filter(o => o.status !== 'canceled')
  const total = live.reduce((s, o) => s + o.price.total, 0)
  const paid = live.reduce((s, o) => s + o.paid, 0)
  const finals = live.filter(o => o.status === 'awaiting_final')
  return {
    count: live.length, total, paid, outstanding: Math.max(0, total - paid),
    awaitingFinal: finals.length, awaitingFinalAmount: finals.reduce((s, o) => s + Math.max(0, o.price.total - o.paid), 0),
  }
}

type QuoteMoney = { price: { total: number }; expiresAt: number }
/** KPI totals for the quotes list, given each quote's effective status. */
export function quoteTotals<T extends QuoteMoney>(quotes: T[], statusOf: (q: T) => 'sent' | 'accepted' | 'expired' | 'rejected', now: number) {
  const by = (s: string) => quotes.filter(q => statusOf(q) === s)
  const open = by('sent'), accepted = by('accepted'), decided = accepted.length + by('expired').length + by('rejected').length
  return {
    openCount: open.length, openValue: open.reduce((s, q) => s + q.price.total, 0),
    acceptedCount: accepted.length, acceptedValue: accepted.reduce((s, q) => s + q.price.total, 0),
    winRate: decided ? Math.round(accepted.length / decided * 100) : null,
    expiringSoon: open.filter(q => q.expiresAt - now < 2 * DAY).length,
  }
}
