export type PendingWorkKind = 'question' | 'tool' | 'review' | 'job' | 'data-request'
export type PendingWorkItem = {
  id: string
  kind: PendingWorkKind
  title: string
  orderCode?: string
  customer: string
  customerLabel?: string
  responsible: string | null
  responsibleLabel: string
  waitingSince: string | null
  dueAt: string | null
  overdue: boolean
  href: string
}
export type PendingWorkResult = { userId: string; items: PendingWorkItem[] }
