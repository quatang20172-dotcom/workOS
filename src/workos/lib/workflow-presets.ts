import type { WorkflowTemplate, WorkflowStep } from './workflow'

export const workflowPresets = [
  { id: 'brand', name: 'Logo & nhận diện', work: ['Phân tích thương hiệu', 'Thiết kế nhận diện'] },
  { id: 'social', name: 'Social post tháng', work: ['Lập lịch nội dung', 'Soạn nội dung & thiết kế'] },
  { id: 'short-video', name: 'Video ngắn', work: ['Viết kịch bản', 'Dựng video ngắn'] },
  { id: 'landing', name: 'Website landing', work: ['Cấu trúc landing', 'Thiết kế & triển khai'] },
] as const
// Preparing a draft has no persistence side effects; only saveWorkflowTemplate writes it.
export function workflowFromPreset(key: string, id: string): WorkflowTemplate {
  const preset = workflowPresets.find(p => p.id === key)
  if (!preset) throw new Error('Mẫu quy trình không tồn tại.')
  const nodes: { name: string; kind: WorkflowStep['kind'] }[] = [
    { name: 'Tiếp nhận yêu cầu', kind: 'human_review' },
    ...preset.work.map(name => ({ name, kind: 'agent' as const })),
    { name: 'Studio duyệt', kind: 'human_review' }, { name: 'Khách duyệt', kind: 'customer_review' }, { name: 'Giao', kind: 'deliver' },
  ]
  return { id, name: preset.name, version: 1, serviceIds: [], rules: [], versionNote: 'Tạo từ mẫu', steps: nodes.map((node, index) => ({
    id: `step-${index + 1}`, ...node, instructions: '', inputs: index ? [`step-${index}`] : [],
    slaHours: node.kind === 'agent' ? 24 : 48, approvalRequired: node.kind !== 'deliver', onReject: index > 1 ? 'step-2' : `step-${index + 1}`,
  })) }
}
