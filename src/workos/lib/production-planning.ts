export type WorkSize = 'S' | 'M' | 'L'
export type ProductionSettings = {
  defaultCapacity: number
  capacities: Record<string, number>
  serviceSizes: Record<string, WorkSize>
  startHour: number
  endHour: number
  workDays: number[]
}
export type SlaRisk = 'ok' | 'tight' | 'late' | 'unknown' | 'closed'
export type ProductionOrder = {
  code: string
  reviewer: string
  risk: SlaRisk
  remainingHours: number
  availableHours: number | null
  unassignedSince: string | null
}
export type StaffLoad = {
  id: string
  name: string
  skills: string[]
  count: number
  points: number
  capacity: number
  tight: number
  late: number
}
export type AssignmentSuggestion = StaffLoad & { skilled: boolean; reason: string }
export type ProductionPlanning = {
  settings: ProductionSettings
  staff: StaffLoad[]
  services: { code: string; name: string }[]
  orders: ProductionOrder[]
  suggestions: AssignmentSuggestion[]
  canAssign: boolean
  canConfigure: boolean
}
export const SLA_LABELS: Record<SlaRisk, string> = {
  ok: 'Ổn', tight: 'Sát hạn', late: 'Trễ', unknown: 'Chưa đủ dữ liệu', closed: 'Đã kết thúc',
}
