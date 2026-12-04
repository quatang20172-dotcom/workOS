import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { APIError } from '../payload-lite'
import { isReviewOverdue, type ReviewRound } from '../collections/review-round-policy'

export async function listReviewRounds(code: string): Promise<(ReviewRound & { overdue: boolean })[]> {
  const orderCode = z.string().trim().min(1).max(100).parse(code)
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  const staff = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'work.manage') ||
    hasStaffPermission(user, 'approvals.manage')
  if (!staff && user.role !== 'customer') throw new APIError('Bạn không có quyền xem vòng duyệt.', 403)
  const payload = await getPayloadClient()
  if (!staff) {
    for (const collection of ['partner-memberships', 'shop-memberships']) {
      const memberships = await payload.find({
        collection, where: { userId: { equals: user.id }, active: { equals: true } },
        overrideAccess: true, depth: 0, limit: 1,
      })
      if (memberships.docs.length) throw new APIError('Dùng tài khoản khách hàng để xem vòng duyệt.', 403)
    }
  }
  const orders = await payload.find({
    collection: 'orders', where: { code: { equals: orderCode } },
    user, overrideAccess: false, depth: 0, limit: 1,
  })
  const order = orders.docs[0] as { id: string; customer: string } | undefined
  if (!order || (!staff && String(order.customer) !== String(user.id))) {
    throw new APIError('Không tìm thấy đơn hàng.', 404)
  }
  const result = await payload.find({
    collection: 'review-rounds',
    where: staff ? { order: { equals: order.id } } : {
      and: [{ order: { equals: order.id } }, { stage: { equals: 'client' } }],
    },
    overrideAccess: true, depth: 0, limit: 0, sort: 'version,createdAt',
  })
  const now = Date.now()
  // Return only the public round contract, never arbitrary document properties.
  return (result.docs as ReviewRound[]).map(round => ({
    id: round.id, order: round.order, version: round.version, stage: round.stage,
    status: round.status, decidedBy: round.decidedBy, decidedAt: round.decidedAt,
    note: round.note, dueAt: round.dueAt, remindedAt: round.remindedAt,
    overdue: isReviewOverdue(round, now),
  }))
}
