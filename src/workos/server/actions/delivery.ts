import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { canReadOriginal, customerPreviewVisible, deliveryInput, deliveryMimeTypes, type OrderAsset } from '@/workos/lib/order-delivery'
import { APIError } from '../payload-lite'
import type { User } from '../types'

async function context(code: string, receipt = false) {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.active === false) throw new APIError('Vui lòng đăng nhập lại.', 401)
  const staff = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'work.manage') || hasStaffPermission(user, 'approvals.manage') || receipt && (hasStaffPermission(user, 'orders.read') || hasStaffPermission(user, 'finance.manage'))
  const payload = await getPayloadClient()
  const found = await payload.find({ collection: 'orders', where: { code: { equals: code } }, limit: 1, depth: 0, user, overrideAccess: false })
  const order = found.docs[0]
  if (!order || (!staff && (user.role !== 'customer' || String(order.customer) !== String(user.id)))) throw new APIError('Không tìm thấy đơn hàng.', 404)
  return { user, staff, payload, order }
}
export async function listOrderAssets(code: string): Promise<OrderAsset[]> {
  const { payload, order, staff } = await context(z.string().min(1).parse(code))
  const found = await payload.find({ collection: 'order-assets', where: { order: { equals: order.id } }, limit: 0, depth: 0, overrideAccess: true })
  // Agent drafts are internal: only staff ever see them, whatever their version.
  return found.docs.filter(a => staff || a.kind !== 'agent-draft' && (a.kind === 'original' ? canReadOriginal(order) : a.version < order.version || a.version === order.version && customerPreviewVisible(order.jobState)))
    .map(a => ({ id: a.id, label: a.label, kind: a.kind, version: a.version, filename: a.filename, mimeType: a.mimeType, filesize: a.filesize, durationSec: a.durationSec, ...(a.capture ? { capture: a.capture } : {}), ...(a.source === 'pdf-page' ? { pdfAsset: String(a.pdfAsset), page: Number(a.page) } : {}), ...(staff && a.kind === 'agent-draft' ? { source: String(a.origin?.path ?? '') } : {}) }))
}
export async function getOrderAssetUrl(input: unknown) {
  const data = z.object({ code: z.string().min(1), asset: z.string().min(1) }).parse(input)
  const { payload, order, staff } = await context(data.code)
  const asset = await payload.findByID({ collection: 'order-assets', id: data.asset, depth: 0, overrideAccess: true })
  if (asset.order !== order.id || !asset.storagePath) throw new APIError('Không tìm thấy tệp.', 404)
  if (!staff && asset.kind === 'agent-draft') throw new APIError('Không tìm thấy tệp.', 404)
  if (!staff && (asset.kind === 'original' ? !canReadOriginal(order) : asset.version > order.version || asset.version === order.version && !customerPreviewVisible(order.jobState))) throw new APIError('Tệp chưa được mở để bàn giao.', 403)
  return { url: await payload.signedUrl(asset.storagePath, 300, asset.kind === 'original' ? asset.filename : undefined) }
}
export async function uploadOrderAsset(input: unknown) {
  const data = deliveryInput.parse(input)
  const { payload, order, user } = await context(data.code)
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền giao tệp.', 403)
  if (order.status === 'canceled' || order.status === 'awaiting_deposit') throw new APIError('Đơn chưa nhận cọc hoặc đã hủy.', 409)
  if (data.kind === 'preview' && !['queued', 'assigned', 'running', 'revision_requested'].includes(order.jobState)) throw new APIError('Bản nháp đang chờ duyệt; không thể thay thế.', 409)
  const mime = data.upload.type || 'application/zip'
  if (!deliveryMimeTypes.includes(mime)) throw new APIError('Chỉ nhận ảnh PNG/JPG/WebP, PDF, MP4, ZIP hoặc TXT.', 400)
  const match = data.upload.dataUrl.match(/^data:[^;]*;base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw new APIError('Tệp không hợp lệ.', 400)
  const bytes = Uint8Array.from(atob(match[1]), c => c.charCodeAt(0))
  if (!bytes.length || bytes.length > 10_000_000) throw new APIError('Tệp phải nhỏ hơn 10 MB.', 400)
  const version = data.kind === 'preview' ? (order.version ?? 0) + 1 : Math.max(1, order.version ?? 0)
  const asset = await payload.create({ collection: 'order-assets', data: { order: order.id, label: data.label, kind: data.kind, version, ...(mime === 'video/mp4' && data.durationSec !== undefined ? { durationSec: data.durationSec } : {}) }, file: { data: bytes, name: data.upload.name.replace(/[^a-zA-Z0-9._-]/g, '_'), mimetype: mime, size: bytes.length }, overrideAccess: true })
  if (data.kind === 'original') await payload.update({ collection: 'orders', id: order.id, data: {}, user, overrideAccess: false, depth: 0 })
  return { id: asset.id }
}
/** Staff turn an agent-written file into the next draft version (still internal until the review round is sent). */
export async function promoteAgentDraftAsset(input: unknown) {
  const data = z.object({ code: z.string().min(1), asset: z.string().min(1), label: z.string().trim().min(2).max(160).optional() }).parse(input)
  const { payload, order, user } = await context(data.code)
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền dùng tệp của agent.', 403)
  const asset = await payload.findByID({ collection: 'order-assets', id: data.asset, depth: 0, overrideAccess: true })
  if (asset.order !== order.id || asset.kind !== 'agent-draft') throw new APIError('Không tìm thấy tệp của agent.', 404)
  if (order.status === 'canceled' || order.status === 'awaiting_deposit' || !['queued', 'assigned', 'running', 'revision_requested'].includes(order.jobState)) throw new APIError('Bản nháp đang chờ duyệt hoặc đơn không ở bước sản xuất.', 409)
  if (!deliveryMimeTypes.includes(asset.mimeType)) throw new APIError('Định dạng tệp không dùng được làm bản nháp.', 400)
  await payload.update({ collection: 'order-assets', id: asset.id, data: { kind: 'preview', version: (order.version ?? 0) + 1, label: data.label ?? String(asset.label).replace(/^Agent · /, ''), promotedBy: user.id, promotedAt: new Date().toISOString() }, overrideAccess: true, depth: 0 })
  return { ok: true }
}
/** Staff discard an agent-written file. */
export async function discardAgentDraftAsset(input: unknown) {
  const data = z.object({ code: z.string().min(1), asset: z.string().min(1) }).parse(input)
  const { payload, order, user } = await context(data.code)
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền bỏ tệp của agent.', 403)
  const asset = await payload.findByID({ collection: 'order-assets', id: data.asset, depth: 0, overrideAccess: true })
  if (asset.order !== order.id || asset.kind !== 'agent-draft') throw new APIError('Không tìm thấy tệp của agent.', 404)
  await payload.delete({ collection: 'order-assets', id: asset.id, overrideAccess: true })
  return { ok: true }
}
export async function submitOrderDraft(code: string) {
  const { payload, order, user } = await context(code)
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền gửi bản nháp.', 403)
  if (order.status !== 'active' || !['queued', 'assigned', 'running', 'revision_requested'].includes(order.jobState)) throw new APIError('Đơn không ở bước sản xuất.', 409)
  const next = (order.version ?? 0) + 1
  const files = await payload.find({ collection: 'order-assets', where: { and: [{ order: { equals: order.id } }, { kind: { equals: 'preview' } }, { version: { equals: next } }] }, overrideAccess: true, limit: 1, depth: 0 })
  if (!files.docs.length) throw new APIError('Tải bản nháp lên trước khi gửi duyệt.', 400)
  await (await import('./reviewRounds')).openReviewRound({ code, version: next, stage: 'internal_qc', submit: true })
  return { ok: true }
}
export async function assignOrderReviewer(input: unknown) {
  const data = z.object({ code: z.string().min(1), reviewer: z.string().min(1) }).parse(input)
  const { payload, order, user } = await context(data.code)
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền phân công.', 403)
  const reviewer = await payload.findByID({ collection: 'users', id: data.reviewer, overrideAccess: true, depth: 0 })
  if (!hasStaffPermission({ ...reviewer, collection: 'users' }, 'approvals.manage')) throw new APIError('Người được chọn không có quyền duyệt.', 400)
  await payload.update({ collection: 'orders', id: order.id, data: { reviewer: reviewer.id }, user, overrideAccess: false, depth: 0 })
  return { ok: true }
}
export async function getOrderReceipt(code: string) {
  const { payload, order, user } = await context(code, true)
  const settings = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true })
  const payments = await payload.find({ collection: 'payments', where: { and: [{ order: { equals: order.id } }, { status: { equals: 'paid' } }] }, limit: 0, depth: 0, user, overrideAccess: false })
  return { code: order.code, brand: order.brand, business: String(settings.businessName || 'AI Studio'), total: Number(order.total), paid: Number(order.paid), payments: payments.docs.map(p => ({ reference: p.reference, amount: Number(p.amount), date: p.paidAt, kind: p.kind })) }
}