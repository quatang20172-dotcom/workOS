import { z } from 'zod'
import type { AssignmentSuggestion, ProductionSettings, SlaRisk, StaffLoad, WorkSize } from '@/workos/lib/production-planning'

export type PlanningRow = Record<string, unknown>
export const planningRef = (value: unknown): string => typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id ?? '') : ''
export const planningTime = (value: unknown): number | null => {
  const time = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : null
}
export const productionSettingsSchema = z.object({
  defaultCapacity: z.number().int().min(1).max(100),
  capacities: z.record(z.string(), z.number().int().min(1).max(100)),
  serviceSizes: z.record(z.string(), z.enum(['S', 'M', 'L'])),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
}).strict().refine(v => v.endHour > v.startHour && new Set(v.workDays).size === v.workDays.length, 'Giờ kết thúc phải sau giờ bắt đầu; ngày làm việc không trùng.')
export const defaultProductionSettings = (): ProductionSettings => ({
  defaultCapacity: 5, capacities: {}, serviceSizes: {}, startHour: 8, endHour: 17, workDays: [1, 2, 3, 4, 5],
})
export function productionSettings(value: unknown): ProductionSettings {
  const result = productionSettingsSchema.safeParse(value)
  return result.success ? result.data : defaultProductionSettings()
}
const HOUR = 3600000
const DAY = 24 * HOUR
const VN_OFFSET = 7 * HOUR
export function workingHoursBetween(from: number, to: number, settings: ProductionSettings): number {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0
  const start = from + VN_OFFSET
  const end = to + VN_OFFSET
  const firstDay = Math.floor(start / DAY)
  const lastDay = Math.floor(end / DAY)
  const isWorking = (day: number) => settings.workDays.includes(((day + 4) % 7 + 7) % 7)
  const partial = (day: number) => isWorking(day) ? Math.max(0, Math.min(end, day * DAY + settings.endHour * HOUR) - Math.max(start, day * DAY + settings.startHour * HOUR)) / HOUR : 0
  if (firstDay === lastDay) return partial(firstDay)
  let hours = partial(firstDay) + partial(lastDay)
  const days = lastDay - firstDay - 1
  const weeks = Math.floor(days / 7)
  hours += weeks * settings.workDays.length * (settings.endHour - settings.startHour)
  for (let i = 0; i < days % 7; i++) if (isWorking(firstDay + 1 + i)) hours += settings.endHour - settings.startHour
  return hours
}
export const productionOpen = (order: PlanningRow) =>
  !['awaiting_deposit', 'awaiting_final', 'completed', 'canceled'].includes(String(order.status)) &&
  !['accepted', 'completed', 'canceled'].includes(String(order.jobState))

export function workSize(service: PlanningRow, settings: ProductionSettings): WorkSize {
  return settings.serviceSizes[String(service.code)] ?? ({ post: 'S', logo: 'M', video: 'L', landing: 'L' } as Record<string, WorkSize>)[String(service.code)] ?? 'M'
}
export function workPoints(service: PlanningRow, settings: ProductionSettings): number {
  return { S: 1, M: 2, L: 3 }[workSize(service, settings)]
}
// Fractions are planning estimates of the original service SLA, not measured runtime.
const REMAINING: Record<string, number> = {
  queued: 1, offered: 1, assigned: 1, running: 0.65, revision_requested: 0.65,
  submitted: 0.3, qc_review: 0.25, pending_approval: 0.25, client_review: 0.1,
}
export function orderSla(order: PlanningRow, service: PlanningRow, settings: ProductionSettings, now: number): { risk: SlaRisk; remainingHours: number; availableHours: number | null } {
  if (!productionOpen(order)) return { risk: 'closed', remainingHours: 0, availableHours: null }
  const snapshot = order.packageSnapshot as { slaDays?: number } | undefined
  const days = Number(snapshot?.slaDays ?? service.slaDays)
  const due = planningTime(order.dueAt)
  const remainingHours = Number.isFinite(days) && days > 0 ? days * (settings.endHour - settings.startHour) * (REMAINING[String(order.jobState)] ?? 1) : 0
  if (due === null || remainingHours === 0) return { risk: 'unknown', remainingHours, availableHours: null }
  const availableHours = workingHoursBetween(now, due, settings)
  const slack = availableHours - remainingHours
  return { risk: due < now || slack < 0 ? 'late' : slack <= 2 ? 'tight' : 'ok', remainingHours, availableHours }
}
export function calculateLoads(staff: PlanningRow[], orders: PlanningRow[], services: PlanningRow[], settings: ProductionSettings, now: number): StaffLoad[] {
  return staff.filter(s => s.active !== false && s.role === 'specialist').map(person => {
    const assigned = orders.filter(o => productionOpen(o) && planningRef(o.reviewer) === String(person.id))
    const serviceFor = (o: PlanningRow) => services.find(s => String(s.id) === planningRef(o.service)) ?? {}
    const risks = assigned.map(o => orderSla(o, serviceFor(o), settings, now).risk)
    return {
      id: String(person.id), name: String(person.name ?? person.id), skills: Array.isArray(person.skills) ? person.skills.filter((s): s is string => typeof s === 'string') : [],
      count: assigned.length, points: assigned.reduce((sum, o) => sum + workPoints(serviceFor(o), settings), 0),
      capacity: settings.capacities[String(person.id)] ?? settings.defaultCapacity,
      tight: risks.filter(r => r === 'tight').length, late: risks.filter(r => r === 'late').length,
    }
  })
}
export function suggestAssignments(loads: StaffLoad[], serviceCode: string, points: number): AssignmentSuggestion[] {
  return loads.map(load => {
    const skilled = load.skills.includes(serviceCode)
    return { ...load, skilled, reason: `${skilled ? 'Đúng kỹ năng dịch vụ' : 'Chưa có kỹ năng dịch vụ'} · ${load.points}/${load.capacity} điểm${load.points + points > load.capacity ? ' · Vượt sức chứa nếu nhận' : ' · Còn sức chứa'}` }
  }).sort((a, b) => Number(b.skilled) - Number(a.skilled) || a.points - b.points || a.id.localeCompare(b.id))
}
export function unassignedDepositSince(order: PlanningRow, payments: PlanningRow[], now: number): string | null {
  if (!productionOpen(order) || planningRef(order.reviewer)) return null
  // Use the latest settled deposit leg so a partial credit leg cannot start the clock early.
  const settled = payments.filter(p => p.kind === 'deposit' && p.status === 'paid' && planningRef(p.order) === String(order.id))
    .map(p => planningTime(p.paidAt)).filter((t): t is number => t !== null)
  if (!settled.length) return null
  const since = Math.max(...settled)
  return now - since > 4 * HOUR ? new Date(since).toISOString() : null
}
