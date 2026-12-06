import type { WorkflowStepRun, WorkflowStep } from './workflow'

export const commercialStages = ['new', 'quoted', 'deposit', 'production', 'review', 'final', 'delivered'] as const
export type CommercialStage = typeof commercialStages[number]
export const commercialLabels: Record<CommercialStage, string> = {
  new: 'Yêu cầu mới', quoted: 'Đã báo giá', deposit: 'Chờ cọc', production: 'Đang sản xuất',
  review: 'Chờ khách duyệt', final: 'Chờ thanh toán cuối', delivered: 'Đã giao',
}
export type PipelineCard = {
  draftBrief?: string
  history?: { stage: CommercialStage; enteredAt: string; estimated?: boolean }[]; commercialAgeDays?: number | null; commercialAgeEstimated?: boolean
  id: string; code: string; brand: string; service: string; serviceName: string; assignee: string; assigneeName: string
  createdAt: number | null; ageDays: number | null; ageEstimated: boolean; value: number; stage: CommercialStage
  href: string; production: boolean; group: string; groupLabel: string; dueAt: string | null
  workflow: null | { revision: number; kind: WorkflowStep['kind']; status: WorkflowStepRun['status']; owner: string; approval: boolean; agentState?: 'running' | 'completed' | 'failed' }
  blocked: boolean
}
export type PipelineView = {
  cards: PipelineCard[]; canManage: boolean; canApprove: boolean; canRun: boolean; generatedAt: number
}
