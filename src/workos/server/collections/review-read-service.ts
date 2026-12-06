import type { Payload } from '../payload-lite'
import { getPayloadClient } from '@/workos/lib/payload'
import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'
import { reviewReadPosition } from './review-thread-policy'

type Comment = Awaited<ReturnType<Payload['findByID']>>
export async function saveReviewRead(load: () => Promise<{ comment: Comment | undefined; reader: string }>, displayed: number) {
  // Atomic document equality preserves other readers, replies and geometry on contention.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { comment, reader } = await load()
    if (!comment) throw new Error('Không tìm thấy ghi chú.')
    const reads = comment.region?.metadata?.reads ?? {}
    const position = Math.max(typeof reads[reader] === 'number' ? reads[reader] : 0, reviewReadPosition(comment.replies ?? [], displayed))
    const next = { ...comment, region: { ...comment.region, metadata: { ...comment.region?.metadata, reads: { ...reads, [reader]: position } } } }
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
