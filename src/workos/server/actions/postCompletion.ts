import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import { z } from 'zod'
import { APIError } from '../payload-lite'
import { brandActor } from '../collections/brand-service.server'
import { csatGroups, feedbackInput, finalLibraryAsset, nextPackages, reorderBrief, type OrderFeedback } from '../collections/post-completion-policy'

async function customerContext() {
  const scope = await brandActor()
  if (scope.user.role !== 'customer') throw new APIError('Dùng tài khoản khách hàng.', 403)
  const payload = await getPayloadClient()
  const memberships = await payload.find({ collection: 'agent-memberships', where: { userId: { equals: scope.user.id }, active: { equals: true } }, overrideAccess: true, depth: 0, limit: 1 })
  if (memberships.docs.length) throw new APIError('Dùng tài khoản khách hàng.', 403)
  return { user: scope.user, payload }
}
async function customerOrder(code: string) {
  const { user, payload } = await customerContext()
  const found = await payload.find({ collection: 'orders', where: { code: { equals: z.string().min(1).max(100).parse(code) } }, user, overrideAccess: false, depth: 0, limit: 1 })
  const order = found.docs[0]
  if (!order || String(order.customer) !== user.id) throw new APIError('Không tìm thấy đơn hàng.', 404)
  return { user, payload, order }
}
export async function saveOrderFeedback(code: string, input: unknown) {
  const feedback = feedbackInput.parse(input)
  const { user, payload, order } = await customerOrder(code)
  if (order.status !== 'completed') throw new APIError('Đơn chưa hoàn tất.', 409)
  const updated = await payload.update({ collection: 'orders', id: order.id, data: { feedback }, user, overrideAccess: false, depth: 0, context: { trustedOrderFeedback: true } })
  return updated.feedback as OrderFeedback
}
export async function getPostCompletion(code: string) {
  const { payload, order } = await customerOrder(code)
  if (order.status !== 'completed') throw new APIError('Đơn chưa hoàn tất.', 409)
  const service = await payload.findByID({ collection: 'services', id: order.service, overrideAccess: false, depth: 0 })
  const services = await payload.find({ collection: 'services', where: { active: { equals: true } }, overrideAccess: false, depth: 0, limit: 0 })
  return { feedback: (order.feedback ?? null) as OrderFeedback | null, draft: reorderBrief(order, service.code), packages: nextPackages(service.code, services.docs) }
}
export async function getFeedbackReport(since = 0) {
  z.number().finite().nonnegative().parse(since)
  const user = await appAuth.currentUser()
  if (!user || user.active === false || !['work.read', 'work.manage', 'approvals.manage', 'reports.read'].some(p => hasStaffPermission(user, p as StaffPermission))) throw new APIError('Bạn không có quyền xem đánh giá.', 403)
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'orders', overrideAccess: true, depth: 0, limit: 0 })
  const orders = result.docs.filter(o => o.feedback && Date.parse(o.feedback.submittedAt) >= since)
  const services = await payload.find({ collection: 'services', overrideAccess: false, depth: 0, limit: 0 })
  const ids = [...new Set(orders.map(o => o.reviewer).filter(Boolean))]
  const staff = ids.length ? await payload.find({ collection: 'users', where: { id: { in: ids } }, overrideAccess: true, depth: 0, limit: 0 }) : { docs: [] }
  return {
    services: csatGroups(orders, 'service').map(g => ({ ...g, label: String(services.docs.find(s => s.id === g.key)?.name ?? 'Dịch vụ đã lưu trữ') })),
    reviewers: csatGroups(orders, 'reviewer').map(g => ({ ...g, label: String(staff.docs.find(s => s.id === g.key)?.name ?? 'Chưa phân công') })),
    low: orders.filter(o => o.feedback.rating <= 3 && !o.feedback.resolvedAt).map(o => ({ code: String(o.code), feedback: o.feedback as OrderFeedback })),
    canResolve: hasStaffPermission(user, 'work.manage'),
  }
}
export async function resolveOrderFeedback(code: string) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || !hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền xử lý đánh giá.', 403)
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'orders', where: { code: { equals: code } }, user, overrideAccess: false, depth: 0, limit: 1 })
  if (!result.docs[0]) throw new APIError('Không tìm thấy đơn.', 404)
  await payload.update({ collection: 'orders', id: result.docs[0].id, data: {}, user, overrideAccess: false, depth: 0, context: { trustedFeedbackResolution: true } })
  return { ok: true }
}
export async function listDeliveryLibrary() {
  const { user, payload } = await customerContext()
  const orders = await payload.find({ collection: 'orders', where: { customer: { equals: user.id }, status: { equals: 'completed' } }, user, overrideAccess: false, depth: 0, limit: 0 })
  const entries: { brand: string; brandKey: string; code: string; id: string; label: string; version: number; filename: string }[] = []
  for (const order of orders.docs.filter(o => String(o.customer) === user.id)) {
    const assets = await payload.find({ collection: 'order-assets', where: { order: { equals: order.id }, kind: { equals: 'original' } }, overrideAccess: true, depth: 0, limit: 0 })
    for (const asset of assets.docs.filter(a => finalLibraryAsset(order, a))) entries.push({ brand: String(order.brand), brandKey: String(order.brandKit || order.brand), code: String(order.code), id: String(asset.id), label: String(asset.label), filename: String(asset.filename), version: Number(asset.version) })
  }
  return entries.sort((a, b) => a.brand.localeCompare(b.brand) || a.code.localeCompare(b.code) || b.version - a.version || a.id.localeCompare(b.id))
}
