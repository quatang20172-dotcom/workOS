import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { reviewReadPosition, reviewUnread } from '../collections/review-thread-policy'
import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'

const key = (value: unknown) => [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)
async function scope() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new Error('Phiên đăng nhập đã hết hạn.')
  if (user.role !== 'customer' && !hasStaffPermission(user, 'work.read') && !hasStaffPermission(user, 'work.manage')) throw new Error('Bạn không có quyền đọc review.')
  const payload = await getPayloadClient()
  const orders = (await payload.find({ collection: 'orders', user, overrideAccess: false, depth: 0, limit: 0 })).docs
  const allowed = new Map(orders.filter(o => user.role !== 'customer' || String(o.customer) === String(user.id)).map(o => [String(o.id), o]))
  const comments = (await payload.find({ collection: 'review-comments', where: { order: { in: [...allowed.keys()] } }, overrideAccess: true, depth: 0, limit: 0 })).docs.filter(c => allowed.has(String(c.order)))
  // A customer must never get an internal-QC unread signal.
  const rounds = user.role === 'customer' ? (await payload.find({ collection: 'review-rounds', user, overrideAccess: false, depth: 0, limit: 0 })).docs : []
  return { user, allowed, comments: comments.filter(c => user.role !== 'customer' || rounds.some(r => String(r.id) === String(c.round) && String(r.order) === String(c.order) && r.stage === 'client')) }
}
export async function listReviewUnread() {
  const { user, allowed, comments } = await scope()
  return comments.map(c => ({ code: String((allowed.get(String(c.order)) as { code?: unknown }).code), thread: key(c.id), count: (c.replies ?? []).length, unread: reviewUnread(c.replies ?? [], c.region?.metadata?.reads, String(user.id)) }))
}
export async function markReviewThreadRead(code: string, thread: number, displayed: number) {
  // Atomic document equality preserves other readers, replies and geometry on contention.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { user, allowed, comments } = await scope()
    const comment = comments.find(c => key(c.id) === thread && (allowed.get(String(c.order)) as { code?: unknown } | undefined)?.code === code)
    if (!comment) throw new Error('Không tìm thấy ghi chú.')
    const reads = comment.region?.metadata?.reads ?? {}
    const position = Math.max(typeof reads[user.id] === 'number' ? reads[user.id] : 0, reviewReadPosition(comment.replies ?? [], displayed))
    const next = { ...comment, region: { ...comment.region, metadata: { ...comment.region?.metadata, reads: { ...reads, [user.id]: position } } } }
    const db = await getBackendAdmin()
    const { id: _id, ...expectedData } = comment
    const { id: _nextId, ...nextData } = next
    if (isLocalBackendMode()) {
      // The local adapter has no conditional UPDATE; recheck and merge via its existing writer.
      const payload = await getPayloadClient()
      const latest = await payload.findByID({ collection: 'review-comments', id: comment.id, overrideAccess: true, depth: 0 })
      if (JSON.stringify(latest) !== JSON.stringify(comment)) continue
      await payload.update({ collection: 'review-comments', id: comment.id, data: { region: next.region }, overrideAccess: true, depth: 0 })
      return { ok: true as const }
    }
    const { data, error } = await db.from('app_docs').update({ data: nextData, updated_at: new Date().toISOString() }).eq('collection', 'review-comments').eq('id', comment.id).eq('data', JSON.stringify(expectedData)).select('id')
    if (error) throw new Error('Không lưu được trạng thái đã đọc.')
    if (data?.length) return { ok: true as const }
  }
  throw new Error('Trao đổi vừa thay đổi. Bạn thử lại.')
}
