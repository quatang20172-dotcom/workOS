import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { canHandleDataRequests } from '../collections/DataRequests'
import { exportProfile, exportOrder, exportQuote, exportCredit, exportBrand } from '../collections/data-export-policy'
import { APIError } from '../payload-lite'

type Row = Record<string, unknown>
export type DataRequest = { id: string; customer: string; kind: 'export' | 'delete'; status: 'open' | 'done' | 'rejected'; createdAt: string; note: string }
const ref = (value: unknown) => typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id) : ''
async function customerActor() {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.role !== 'customer') throw new APIError('Vui lòng đăng nhập tài khoản khách hàng.', 403)
  const payload = await getPayloadClient()
  for (const collection of ['partner-memberships', 'shop-memberships', 'agent-memberships']) {
    const result = await payload.find({ collection, where: { userId: { equals: user.id }, active: { equals: true } }, overrideAccess: true, depth: 0, limit: 1 })
    if (result.docs.length) throw new APIError('Chức năng dành cho tài khoản khách hàng.', 403)
  }
  return { user, payload }
}
export async function listOwnDataRequests(): Promise<DataRequest[]> {
  const { user, payload } = await customerActor()
  const result = await payload.find({ collection: 'data-requests', where: { customer: { equals: user.id } }, overrideAccess: false, user, depth: 0, limit: 0 })
  return (result.docs as Row[]).filter(row => ref(row.customer) === user.id).map(row => ({ id: String(row.id), customer: user.id, kind: row.kind as DataRequest['kind'], status: row.status as DataRequest['status'], createdAt: String(row.createdAt), note: typeof row.note === 'string' ? row.note : '' }))
}
export async function exportOwnData() {
  const { user, payload } = await customerActor()
  const ownRows = async (collection: string) => {
    const result = await payload.find({ collection, where: { customer: { equals: user.id } }, overrideAccess: true, depth: 0, limit: 0 })
    return (result.docs as Row[]).filter(row => ref(row.customer) === user.id)
  }
  const [orders, quotes, credit, brands] = await Promise.all(['orders', 'quotes', 'credit-transactions', 'brand-kits'].map(ownRows))
  const data = { exportedAt: new Date().toISOString(), profile: exportProfile(user), orders: orders.map(exportOrder), quotes: quotes.map(exportQuote), credit: credit.map(exportCredit), brandKits: brands.map(exportBrand) }
  await payload.create({ collection: 'data-requests', data: { customer: user.id, kind: 'export', status: 'done' }, user, overrideAccess: true, context: { trustedDataRequestWrite: true }, depth: 0 })
  return data
}
export async function requestAccountDeletion(input: { confirmation: string }) {
  const { user, payload } = await customerActor()
  if (input?.confirmation !== 'XÓA') throw new APIError('Nhập XÓA để xác nhận gửi yêu cầu.', 400)
  const previous = await payload.find({ collection: 'data-requests', where: { customer: { equals: user.id }, kind: { equals: 'delete' }, status: { equals: 'open' } }, overrideAccess: true, depth: 0, limit: 1 })
  if (previous.docs.length) return { id: String(previous.docs[0].id) }
  const row = await payload.create({ collection: 'data-requests', data: { customer: user.id, kind: 'delete', status: 'open' }, user, overrideAccess: true, context: { trustedDataRequestWrite: true }, depth: 0 })
  return { id: String(row.id) }
}
export async function handleDataRequest(input: { id: string; status: 'done' | 'rejected'; note?: string }) {
  const user = await appAuth.currentUser()
  if (!user || !canHandleDataRequests(user)) throw new APIError('Bạn không có quyền xử lý yêu cầu dữ liệu.', 403)
  if (!input || typeof input.id !== 'string' || !['done', 'rejected'].includes(input.status) || input.note !== undefined && typeof input.note !== 'string') throw new APIError('Yêu cầu không hợp lệ.', 400)
  const payload = await getPayloadClient()
  await payload.update({ collection: 'data-requests', id: input.id, data: { status: input.status, note: input.note ?? '' }, user, overrideAccess: true, context: { trustedDataRequestWrite: true }, depth: 0 })
  return { ok: true }
}
