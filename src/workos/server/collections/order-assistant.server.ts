import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { APIError } from '../payload-lite'
import type { BrandKit } from '@/workos/lib/brand-kit'


export async function assistantOrder(code: string, write = false) {
  const parsed = z.string().trim().min(1).max(80).parse(code)
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.collection !== 'users') throw new APIError('Vui lòng đăng nhập.', 401)
  if (!(write ? hasStaffPermission(user, 'work.manage') : ['work.read', 'work.manage', 'approvals.manage'].some(p => hasStaffPermission(user, p as 'work.read')))) throw new APIError('Bạn không có quyền xem trợ lý cho đơn.', 403)
  const payload = await getPayloadClient()
  const found = await payload.find({ collection: 'orders', where: { code: { equals: parsed } }, user, overrideAccess: false, depth: 0, limit: 1 })
  const order = found.docs.find(d => d.code === parsed)
  if (!order) throw new APIError('Không tìm thấy đơn hàng được phép đọc.', 404)
  // The hidden snapshot is read only after the normal collection access check.
  const full = await payload.findByID({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0 })
  return { user, payload, order: full as typeof full & { brandSnapshot?: BrandKit | null; aiCostCapUsd?: number | null } }
}
