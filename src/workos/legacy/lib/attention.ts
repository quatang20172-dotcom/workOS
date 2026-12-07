// One source for "needs me" counts, so the sidebar badge, the Cần xử lý tabs, the dashboard and the bell agree.
import type { PendingWorkItem, PendingWorkResult } from '@/workos/lib/pending-work'

type OrderLike = { code: string; status: string; job: string; reviewer?: string | null; reviewRounds?: { minorChangesStatus?: string | null }[] }
type AttentionDB = {
  orders: OrderLike[]
  threads: { unread: number }[]
  session: { staff: string; member?: string }
}

/** Waiting on the signed-in person: assigned to them, or not assigned to anyone yet. */
export const needsMe = (item: Pick<PendingWorkItem, 'responsible'>, userId?: string) => !item.responsible || item.responsible === userId

/** Stages where the studio itself must check the work (customer review is waiting on the customer, not on us). */
export const QC_STAGES = ['pending_approval', 'qc_review', 'submitted']
export const needsStudioCheck = (o: OrderLike) => o.status !== 'canceled' && (QC_STAGES.includes(o.job) || Boolean(o.reviewRounds?.some(r => r.minorChangesStatus === 'pending_studio')))

/** QC queue as the Kiểm tra chất lượng tab shows it: specialists see what is assigned to them. */
export function qcQueue<T extends OrderLike>(db: { orders: T[]; session: AttentionDB['session'] }, includeOthers = false): T[] {
  const mineOnly = db.session.staff === 'specialist' && !includeOthers
  return (db.orders ?? []).filter(o => needsStudioCheck(o) && (!mineOnly || o.reviewer === db.session.member))
}

export type AttentionCounts = { pending: number | null; qc: number; unread: number; total: number }
export function attentionCounts(db: AttentionDB, pending: PendingWorkResult | null): AttentionCounts {
  const mine = pending ? pending.items.filter(item => needsMe(item, pending.userId)).length : null
  const qc = qcQueue(db).length
  const unread = (db.threads ?? []).reduce((sum, thread) => sum + thread.unread, 0)
  return { pending: mine, qc, unread, total: (mine ?? 0) + qc + unread }
}

type LateOrder = Omit<OrderLike, 'reviewRounds'> & { dueAt: number; version?: number; reviewRounds?: { version?: number; status?: string; dueAt?: string | null }[] }
/** Late = past the order due time or past a pending customer-review round's due time, and not finished. Same rule as Bảng việc › Quá hạn. */
export function isLate(o: LateOrder, now = Date.now()) {
  if (o.status === 'canceled' || ['accepted', 'completed'].includes(o.job)) return false
  const reviewLate = o.reviewRounds?.some(r => r.version === o.version && r.status === 'pending' && r.dueAt && Date.parse(r.dueAt) < now) ?? false
  return reviewLate || o.dueAt < now
}
