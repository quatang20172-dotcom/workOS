import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'
import { APIError } from '../payload-lite'

// Only workflow documents are replaced, never an order snapshot.
let queue: Promise<unknown> = Promise.resolve()
export function serializeWorkflow<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work)
  queue = next.catch(() => undefined)
  return next
}
export async function readWorkflowDocument(id: string): Promise<Record<string, unknown> | null> {
  const db = await getBackendAdmin()
  const { data, error } = await db.from('app_docs').select('data').eq('collection', 'workflows').eq('id', id).maybeSingle()
  if (error) throw new APIError('Không đọc được quy trình.', 503)
  return data?.data ?? null
}
export async function writeWorkflowDocument(id: string, expected: Record<string, unknown> | null, next: Record<string, unknown>) {
  const db = await getBackendAdmin()
  const row = { collection: 'workflows', id, data: next, updated_at: new Date().toISOString() }
  if (!expected) {
    const { error } = await db.from('app_docs').insert(row)
    if (error) throw new APIError('Quy trình đã được tạo. Hãy tải lại.', 409)
  } else if (isLocalBackendMode()) {
    // Filesystem adapter is single-process; serialize the read/compare/write region.
    if (JSON.stringify(await readWorkflowDocument(id)) !== JSON.stringify(expected)) throw new APIError('Quy trình đã thay đổi. Hãy tải lại.', 409)
    const { error } = await db.from('app_docs').upsert(row)
    if (error) throw new APIError('Không lưu được quy trình.', 503)
  } else {
    const { data, error } = await db.from('app_docs').update({ data: next, updated_at: row.updated_at })
      .eq('collection', 'workflows').eq('id', id).eq('data', JSON.stringify(expected)).select('id')
    if (error || !data?.length) throw new APIError('Quy trình đã thay đổi. Hãy tải lại.', 409)
  }
}
