import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import type { User } from '../types'
import { notificationContent } from '@/workos/lib/notification-outbox'
import type { NotificationCandidate } from './notification-outbox-policy'

type Profile = { id: string; name?: string; role?: string; active?: boolean; staffPermissions?: unknown }
export function reviewParticipants(users: Profile[], customer: string) {
  return users.filter(u => u.active !== false && (String(u.id) === customer || hasStaffPermission({ ...u, collection: 'users' } as unknown as User, 'work.manage'))).map(u => ({ id: String(u.id), name: String(u.name || (String(u.id) === customer ? 'Khách hàng' : 'Studio')) }))
}
export function checkedReviewMentions(value: unknown, participants: { id: string }[]) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 10 || value.some(id => typeof id !== 'string' || !participants.some(p => p.id === id))) throw new Error('Người được nhắc không thuộc trao đổi này.')
  return [...new Set(value)] as string[]
}
type Order = { id: string; code: string; customer: string; status: string }
type Round = { id: string; order: string; stage: string }
type Comment = { id: string; order: string; round?: string; replies?: { mentions?: string[]; sentAt: string }[] }
export function reviewMentionCandidates(comments: Comment[], orders: Order[], rounds: Round[], users: Profile[]): NotificationCandidate[] {
  return comments.flatMap(c => {
    const order = orders.find(o => String(o.id) === String(c.order) && o.status !== 'canceled')
    if (!order) return []
    const people = reviewParticipants(users, String(order.customer))
    return (c.replies ?? []).flatMap((r, index) => [...new Set(r.mentions ?? [])].flatMap(id => {
      if (!people.some(p => p.id === id)) return []
      const customer = id === String(order.customer)
      if (customer && !rounds.some(round => String(round.id) === String(c.round) && String(round.order) === String(order.id) && round.stage === 'client')) return []
      const payload = notificationContent('review_mention', order.code)
      if (!customer) payload.href = `#/admin/viec/${encodeURIComponent(order.code)}`
      return [{ event: 'review_mention' as const, job: `review:${c.id}:reply:${index}:${r.sentAt}`, recipient: id, payload }]
    }))
  })
}
