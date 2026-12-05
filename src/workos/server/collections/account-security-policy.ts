import { getPayloadClient } from '@/workos/lib/payload'
import { APIError } from '../payload-lite'

const locks = new Map<string, Promise<unknown>>()
// Serialize password changes and resets for the same target in this process.
export async function withPasswordLock<T>(id: string, work: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(work)
  locks.set(id, next)
  try { return await next } finally { if (locks.get(id) === next) locks.delete(id) }
}

export async function consumePasswordAttempt(id: string) {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'password-attempts', where: { id: { equals: id } }, overrideAccess: true, depth: 0, limit: 1 })
  const row = result.docs[0] as { startedAt?: number; count?: number } | undefined
  const now = Date.now()
  const fresh = !row || !Number.isFinite(row.startedAt) || now - Number(row.startedAt) >= 15 * 60_000
  const count = fresh ? 0 : Number(row.count) || 0
  if (count >= 5) throw new APIError('Bạn đã thử 5 lần. Vui lòng thử lại sau 15 phút.', 429)
  const data = { startedAt: fresh ? now : row!.startedAt, count: count + 1 }
  if (row) await payload.update({ collection: 'password-attempts', id, data, overrideAccess: true, depth: 0 })
  else await payload.create({ collection: 'password-attempts', data: { id, ...data }, overrideAccess: true, depth: 0 })
}
