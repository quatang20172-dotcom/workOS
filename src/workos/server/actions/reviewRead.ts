import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { reviewUnread } from '../collections/review-thread-policy'
import { saveReviewRead } from '../collections/review-read-service'

const key = (value: unknown) => [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)
async function scope() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new Error('Phiên đăng nhập đã hết hạn.')
  if (user.role !== 'customer' && !hasStaffPermission(user, 'work.read') && !hasStaffPermission(user, 'work.manage')) throw new Error('Bạn không có quyền đọc review.')
  const payload = await getPayloadClient()
  const orders = (await payload.find({ collection: 'orders', user, overrideAccess: false, depth: 0, limit: 0 })).docs
  const allowed = new Map(orders.filter(o => user.role !== 'customer' || String(o.customer) === String(user.id)).map(o => [String(o.id), o]))
  const comments = (await payload.find({ collection: 'review-comments', where: { order: { in: [...allowed.keys()] } }, overrideAccess: true, depth: 0, limit: 0 })).docs.filter(c => allowed.has(String(c.order)))
  // A customer must never get an internal-QC unread signal. Review rounds deny all collection-level
  // reads (dedicated actions authorize them), so read them trusted but only for this customer's own orders.
  const rounds = user.role === 'customer' && allowed.size ? (await payload.find({ collection: 'review-rounds', where: { order: { in: [...allowed.keys()] }, stage: { equals: 'client' } }, overrideAccess: true, depth: 0, limit: 0 })).docs.filter(r => allowed.has(String(r.order))) : []
  return { user, allowed, comments: comments.filter(c => user.role !== 'customer' || rounds.some(r => String(r.id) === String(c.round) && String(r.order) === String(c.order) && r.stage === 'client')) }
}
export async function listReviewUnread() {
  const { user, allowed, comments } = await scope()
  return comments.map(c => ({ code: String((allowed.get(String(c.order)) as { code?: unknown }).code), thread: key(c.id), count: (c.replies ?? []).length, unread: reviewUnread(c.replies ?? [], c.region?.metadata?.reads, String(user.id)) }))
}
export async function markReviewThreadRead(code: string, thread: number, displayed: number) {
  return saveReviewRead(async () => {
    const { user, allowed, comments } = await scope()
    const comment = comments.find(c => key(c.id) === thread && (allowed.get(String(c.order)) as { code?: unknown } | undefined)?.code === code)
    return { comment, reader: String(user.id) }
  }, displayed)
}
