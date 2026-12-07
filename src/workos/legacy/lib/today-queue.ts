// Dashboard "Việc cần bạn xử lý hôm nay": one list built from pending work, the QC queue, unread chats, SLA risk and alerts.
// Repeated items (four "Vòng duyệt khách hàng" rows) collapse into one row with a count and the order codes/customers.
import type { PendingWorkItem, PendingWorkKind } from '@/workos/lib/pending-work'
import type { StatusTone } from './status'

export type QueueRef = { label: string; href: string }
export type QueueRow = {
  key: string
  type: string
  tone: StatusTone
  title: string
  count: number
  refs: QueueRef[]
  owner?: string
  dueAt?: number
  overdue: boolean
  action: { label: string; href: string }
  mine?: boolean
  /** Where "see all" goes once several rows merge. */
  listHref?: string
}

export const PENDING_KIND_LABEL: Record<PendingWorkKind, string> = { question: 'Câu hỏi', tool: 'Duyệt công cụ', review: 'Vòng duyệt', job: 'Cần can thiệp', 'data-request': 'Yêu cầu dữ liệu' }
export const PENDING_KIND_ACTION: Record<PendingWorkKind, string> = { question: 'Trả lời', tool: 'Duyệt', review: 'Duyệt', job: 'Xử lý', 'data-request': 'Xử lý' }
const PENDING_KIND_TONE: Record<PendingWorkKind, StatusTone> = { question: 'info', tool: 'accent', review: 'accent', job: 'warn', 'data-request': 'neutral' }

const refLabel = (item: Pick<PendingWorkItem, 'orderCode' | 'customerLabel' | 'customer'>) =>
  [item.orderCode, item.customerLabel || item.customer].filter(Boolean).join(' · ') || 'Chưa liên kết đơn'

/** Groups pending work by kind + title; one row per distinct job to do, with every order/customer it covers. */
export function groupPendingWork(items: PendingWorkItem[], userId?: string, listHref = '#/admin/hop-thu/viec-cho'): QueueRow[] {
  const groups = new Map<string, PendingWorkItem[]>()
  for (const item of items) {
    // Work held by someone else (another staff member or the customer) never merges with work waiting on you.
    const owner = !item.responsible || item.responsible === userId ? 'me' : 'other'
    const key = `${owner}:${item.kind}:${item.title.trim().toLowerCase()}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()].map(([key, list]) => {
    const first = list[0]
    const owners = [...new Set(list.map(i => i.responsibleLabel).filter(Boolean))]
    const dues = list.map(i => i.dueAt ? Date.parse(i.dueAt) : NaN).filter(n => !Number.isNaN(n))
    const refs = [...new Map(list.map(i => [refLabel(i), { label: refLabel(i), href: i.href }])).values()]
    const mine = key.startsWith('me:')
    const verb = mine ? PENDING_KIND_ACTION[first.kind] : 'Theo dõi'
    return {
      key: 'pending:' + key,
      type: PENDING_KIND_LABEL[first.kind],
      tone: mine ? PENDING_KIND_TONE[first.kind] : 'neutral',
      title: first.title,
      count: list.length,
      refs,
      owner: owners.length === 1 ? owners[0] : owners.length > 1 ? 'Nhiều người' : undefined,
      dueAt: dues.length ? Math.min(...dues) : undefined,
      overdue: list.some(i => i.overdue),
      mine,
      action: list.length === 1 ? { label: verb, href: first.href } : { label: `${verb} ${list.length} việc`, href: listHref },
    }
  })
}

/** Rows that share a title (same alert on several orders) merge the same way pending work does. */
export function groupRows(rows: QueueRow[]): QueueRow[] {
  const map = new Map<string, QueueRow>()
  for (const row of rows) {
    const key = `${row.type}:${row.title}`
    const prev = map.get(key)
    if (!prev) { map.set(key, { ...row, key: row.key }); continue }
    map.set(key, {
      ...prev,
      count: prev.count + row.count,
      refs: [...prev.refs, ...row.refs],
      overdue: prev.overdue || row.overdue,
      dueAt: prev.dueAt === undefined ? row.dueAt : row.dueAt === undefined ? prev.dueAt : Math.min(prev.dueAt, row.dueAt),
      action: { label: prev.action.label.replace(/ \d+ việc$/, '') + ` ${prev.count + row.count} việc`, href: row.listHref ?? prev.action.href },
    })
  }
  return [...map.values()]
}

const TONE_RANK: Record<StatusTone, number> = { danger: 0, warn: 1, accent: 2, info: 3, neutral: 4, ok: 5 }
/** Overdue first, then the most urgent tone, then the nearest due time. */
export const sortQueue = (rows: QueueRow[]) => rows.slice().sort((a, b) =>
  Number(b.overdue) - Number(a.overdue) || TONE_RANK[a.tone] - TONE_RANK[b.tone] || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))

/** Start of the KPI period on the Vietnam clock: "Hôm nay" is since local midnight, 7/30 ngày are rolling windows. */
export type KpiPeriod = 1 | 7 | 30
export function periodStart(period: KpiPeriod, now = Date.now()) {
  if (period !== 1) return now - period * 24 * 3600_000
  const vn = new Date(now + 7 * 3600_000)
  return Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate()) - 7 * 3600_000
}
