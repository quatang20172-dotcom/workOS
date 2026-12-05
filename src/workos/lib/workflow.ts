import { z } from 'zod'

const id = z.string().trim().min(1).max(100)
export const workflowStepSchema = z.object({
  id, name: z.string().trim().min(1).max(200), kind: z.enum(['agent', 'human_review', 'customer_review', 'deliver']),
  agentId: id.optional(), instructions: z.string().max(10000), inputs: z.array(id).max(50),
  slaHours: z.number().finite().positive().max(8760), approvalRequired: z.boolean(), onReject: id,
}).strict()
export const workflowTemplateSchema = z.object({
  id, name: z.string().trim().min(1).max(200), serviceIds: z.array(id).max(500),
  version: z.number().int().positive(), steps: z.array(workflowStepSchema).min(1).max(50),
}).strict().superRefine((template, ctx) => {
  const ids = template.steps.map(step => step.id)
  if (new Set(ids).size !== ids.length || new Set(template.serviceIds).size !== template.serviceIds.length)
    ctx.addIssue({ code: 'custom', message: 'Mã bước hoặc dịch vụ bị trùng.' })
  template.steps.forEach((step, index) => {
    if (!ids.slice(0, index).includes(step.onReject) && step.onReject !== step.id)
      ctx.addIssue({ code: 'custom', message: 'Bước quay lại phải là bước hiện tại hoặc trước đó.' })
    if (new Set(step.inputs).size !== step.inputs.length || step.inputs.some(input => !ids.slice(0, index).includes(input)))
      ctx.addIssue({ code: 'custom', message: 'Đầu vào chỉ được lấy từ bước trước.' })
  })
})
export type WorkflowStep = z.infer<typeof workflowStepSchema>
export type WorkflowTemplate = z.infer<typeof workflowTemplateSchema>
export const stepRunSchema = z.object({
  stepId: id, attempt: z.number().int().positive(),
  status: z.enum(['pending', 'running', 'waiting_approval', 'done', 'rejected', 'failed']),
  startedAt: z.string().datetime().optional(), finishedAt: z.string().datetime().optional(),
  rejectionReason: z.string().max(2000).optional(),
  agentVersion: z.string().max(100).optional(),
  executionKey: z.string().uuid().optional(), outputRef: z.string().max(300).optional(), cost: z.number().finite().nonnegative().optional(),
  costUnit: z.enum(['usd', 'credits']).optional(), costSource: z.enum(['estimated', 'confirmed', 'provider']).optional(),
  actor: z.string().max(100).optional(), error: z.string().max(1000).optional(),
})
export const workflowRunSchema = z.object({
  template: workflowTemplateSchema, templateVersion: z.number().int().positive(),
  currentStep: z.string().nullable(), revision: z.number().int().nonnegative(), stepRuns: z.array(stepRunSchema),
})
export type WorkflowRun = z.infer<typeof workflowRunSchema>
export type WorkflowStepRun = z.infer<typeof stepRunSchema>
export const workflowStatusLabels: Record<WorkflowStepRun['status'], string> = {
  pending: 'Chờ thực hiện', running: 'Đang chạy', waiting_approval: 'Chờ duyệt',
  done: 'Hoàn tất', rejected: 'Yêu cầu sửa', failed: 'Thất bại',
}
export function defaultWorkflow(): WorkflowTemplate {
  const names = ['Brief', 'Lập kế hoạch', 'Viết nội dung', 'Kiểm tra chất lượng', 'Studio duyệt', 'Khách duyệt', 'Giao']
  return { id: 'studio-default', name: 'Quy trình Studio', serviceIds: [], version: 1, steps: names.map((name, index) => ({
    id: `step-${index + 1}`, name, kind: index === 0 || index === 4 ? 'human_review' : index === 5 ? 'customer_review' : index === 6 ? 'deliver' : 'agent',
    instructions: '', inputs: index ? [`step-${index}`] : [], slaHours: 24,
    approvalRequired: index === 0 || index === 4 || index === 5, onReject: index > 1 ? 'step-2' : 'step-1',
  })) }
}
