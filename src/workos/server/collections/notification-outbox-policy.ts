import { createHash } from 'node:crypto'
import { finalizedAcceptance } from './review-acceptance-policy'
import { notificationContent, type NotificationEvent, type NotificationChannel } from '@/workos/lib/notification-outbox'

export const MAX_ATTEMPTS = 5
export const retryDelay = (attempts: number) => 60_000 * 2 ** Math.max(0, attempts - 1)
export const outboxKey = (event: NotificationEvent, job: string, recipient: string, channel: NotificationChannel) => createHash('sha256').update(JSON.stringify([event, job, recipient, channel])).digest('hex').slice(0, 48)
type Source = { id: string; code: string; customer: string; status: string; createdAt: string; updatedAt?: string; jobState?: string; version?: number; paid?: number }
type Round = { id: string; order: string; version: number; stage: string; status: string; createdAt: string; decidedBy?: string; acceptance?: unknown; acceptanceHash?: unknown }
export type NotificationCandidate = { event: NotificationEvent; job: string; recipient: string; payload: ReturnType<typeof notificationContent> }
export function notificationCandidates(quotes: Source[], orders: Source[], rounds: Round[], now: number): NotificationCandidate[] {
  const result: NotificationCandidate[] = []
  const add = (event: NotificationEvent, source: Source, job: string) => result.push({ event, job, recipient: String(source.customer), payload: notificationContent(event, source.code, event === 'quote_sent') })
  for (const quote of quotes) if (quote.status === 'sent') add('quote_sent', quote, `quote:${quote.id}`)
  const ordersById = new Map(orders.map(order => [order.id, order]))
  for (const round of rounds) {
    const order = ordersById.get(round.order)
    const acceptance = finalizedAcceptance(round)
    if (order && acceptance && String(order.customer) === acceptance.snapshot.customer.accountId) add('order_accepted', order, `round:${round.id}`)
  }
  for (const order of orders) {
    if (order.status === 'canceled') continue
    if (Number(order.paid) > 0 && ['active', 'awaiting_final', 'completed'].includes(order.status)) add('deposit_confirmed', order, `order:${order.id}`)
    if (order.jobState === 'revision_requested') {
      const round = rounds.find(r => r.order === order.id && r.version === order.version && r.stage === 'client' && r.status === 'changes_requested')
      if (round) add('revision_requested', order, `round:${round.id}`)
    }
    if (order.status === 'awaiting_deposit' && now - Date.parse(order.createdAt) >= 86400000) add('deposit_reminder', order, `order:${order.id}`)
    if (order.status === 'completed') add('order_completed', order, `order:${order.id}`)
    if (order.status === 'awaiting_final') add('final_payment_reminder', order, `order:${order.id}`)
    if (order.status === 'active' && order.jobState === 'client_review') {
      const round = rounds.find(r => r.order === order.id && r.version === order.version && r.stage === 'client' && r.status === 'pending')
      if (!round) continue
      add('draft_pending', order, `round:${round.id}`)
      if (now - Date.parse(round.createdAt) >= 48 * 3600000) add('approval_reminder', order, `round:${round.id}`)
    }
  }
  return result
}
export function preferenceAllows(event: NotificationEvent, preferences?: { draft?: boolean; payment?: boolean }) {
  if (event === 'review_mention' || event === 'order_accepted') return preferences?.draft !== false
  if (event === 'workflow_waiting' || event === 'workflow_overdue') return preferences?.draft !== false
  if (event === 'revision_requested' || event === 'draft_pending' || event === 'approval_reminder') return preferences?.draft !== false
  if (event === 'deposit_confirmed' || event === 'deposit_reminder' || event === 'final_payment_reminder') return preferences?.payment !== false
  return true
}
