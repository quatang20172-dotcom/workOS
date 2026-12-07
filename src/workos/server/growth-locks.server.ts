// Race-safe usage slots for growth promotions without SQL: each slot is an app_docs row in 'growth-locks' created
// with INSERT (never upsert), so the (collection, id) primary key lets only one request take a given slot.
import { getBackendAdmin } from './local-backend.server'
import { APIError } from './payload-lite'
import { getPayloadClient } from '@/workos/lib/payload'

const collection = 'growth-locks'

/** Takes the first free slot `${prefix}${n}` for n in 1..limit; returns its id, or null when all are taken. */
export async function takeSlot(prefix: string, limit: number, data: Record<string, unknown>): Promise<string | null> {
  const db = await getBackendAdmin()
  for (let n = 1; n <= limit; n++) {
    const id = `${prefix}${n}`
    const { error } = await db.from('app_docs').insert({ collection, id, data: { ...data, at: new Date().toISOString() }, updated_at: new Date().toISOString() })
    if (!error) return id
    const existing = await db.from('app_docs').select('id').eq('collection', collection).eq('id', id).maybeSingle()
    if (existing.error) throw new APIError('Không giữ được lượt dùng mã; vui lòng thử lại.', 500)
    if (!existing.data) throw new APIError('Không giữ được lượt dùng mã; vui lòng thử lại.', 500)
  }
  return null
}

export async function releaseSlots(ids: string[]) {
  if (!ids.length) return
  const db = await getBackendAdmin()
  for (const id of ids) {
    const { error } = await db.from('app_docs').delete().eq('collection', collection).eq('id', id)
    if (error) throw new APIError('Không nhả được lượt dùng mã.', 500)
  }
}

/** Lock ids currently held for a prefix (used to reclaim slots whose quote expired without an order). */
export async function slotsWithPrefix(prefix: string): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const payload = await getPayloadClient()
  const all = await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })
  return (all.docs as { id: string }[]).filter(d => String(d.id).startsWith(prefix)).map(d => ({ id: String(d.id), data: d as Record<string, unknown> }))
}
