import { readStudioSettingsRaw, writeStudioSettings } from '../collections/settings-cas.server'
import { settingsFieldMutation } from '../collections/settings-cas'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import type { ProductionPlanning, ProductionSettings } from '@/workos/lib/production-planning'
import { APIError } from '../payload-lite'
import {
  calculateLoads, orderSla, planningRef, productionOpen, productionSettings, productionSettingsSchema,
  suggestAssignments, unassignedDepositSince, workPoints, type PlanningRow,
} from '../collections/production-planning-policy'

async function identity() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  return user
}
export async function getProductionPlanning(code?: string): Promise<ProductionPlanning> {
  const user = await identity()
  const canRead = ['work.read', 'work.manage', 'approvals.manage'].some(p => hasStaffPermission(user, p as 'work.read'))
  const canConfigure = hasStaffPermission(user, 'settings.manage')
  if (!canRead && !canConfigure) throw new APIError('Bạn không có quyền xem tải việc.', 403)
  const payload = await getPayloadClient()
  const rows = async (collection: string): Promise<PlanningRow[]> =>
    (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs
  const [global, services, people, orders, payments] = await Promise.all([
    payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 }),
    rows('services'),
    rows('users'),
    canRead ? rows('orders') : [],
    canRead ? rows('payments') : [],
  ])
  const settings = productionSettings(global.productionPlanning)
  const now = Date.now()
  const staff = calculateLoads(people, orders, services, settings, now)
  const selected = code ? orders.find(o => o.code === code) : undefined
  const serviceFor = (o: PlanningRow) => services.find(s => String(s.id) === planningRef(o.service)) ?? {}
  return {
    settings, staff, services: services.map(s => ({ code: String(s.code), name: String(s.name ?? s.code) })),
    orders: orders.map(o => ({
      code: String(o.code), reviewer: planningRef(o.reviewer), ...orderSla(o, serviceFor(o), settings, now),
      unassignedSince: unassignedDepositSince(o, payments, now),
    })),
    // Do not count the selected job twice when suggesting its current assignee.
    suggestions: selected && productionOpen(selected) ? suggestAssignments(
      calculateLoads(people, orders.filter(o => o.id !== selected.id), services, settings, now),
      String(serviceFor(selected).code ?? ''), workPoints(serviceFor(selected), settings),
    ) : [],
    canAssign: hasStaffPermission(user, 'work.manage'), canConfigure,
  }
}
export async function saveProductionSettings(input: ProductionSettings): Promise<void> {
  const user = await identity()
  if (!hasStaffPermission(user, 'settings.manage')) throw new APIError('Bạn không có quyền cập nhật cài đặt.', 403)
  const result = productionSettingsSchema.safeParse(input)
  if (!result.success) throw new APIError('Sức chứa hoặc giờ làm việc chưa hợp lệ.', 400)
  const raw = await readStudioSettingsRaw()
  await writeStudioSettings([settingsFieldMutation(raw, 'productionPlanning', result.data)])
}
export async function assignProductionOrder(code: string, specialistId: string): Promise<void> {
  const user = await identity()
  if (!hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền phân công.', 403)
  const payload = await getPayloadClient()
  const found = await payload.find({ collection: 'orders', where: { code: { equals: code } }, limit: 1, user, overrideAccess: false, depth: 0 })
  const order = found.docs[0]
  if (!order || !productionOpen(order)) throw new APIError('Việc không còn nhận phân công.', 400)
  const person = await payload.findByID({ collection: 'users', id: specialistId, overrideAccess: true, depth: 0 })
  if (!person || person.active === false || person.role !== 'specialist') throw new APIError('Chuyên viên không hoạt động.', 400)
  await payload.update({ collection: 'orders', id: order.id, data: { reviewer: specialistId }, user, overrideAccess: false, depth: 0 })
}
