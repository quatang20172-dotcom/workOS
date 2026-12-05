import { workflowRunSchema } from '@/workos/lib/workflow'
import { notificationContent } from '@/workos/lib/notification-outbox'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { latestStep, workflowOverdue } from './workflow-policy'
import type { NotificationCandidate } from './notification-outbox-policy'

type Row = Record<string, unknown>
export function workflowNotificationCandidates(documents: Row[], orders: Row[], users: Row[], now: number): NotificationCandidate[] {
  const result: NotificationCandidate[] = []
  for (const doc of documents) {
    const parsed = workflowRunSchema.safeParse(doc.run)
    const order = orders.find(o => String(o.id) === String(doc.order))
    if (!parsed.success || !order || ['canceled', 'awaiting_deposit'].includes(String(order.status))) continue
    const run = parsed.data
    const current = latestStep(run)
    const step = run.template.steps.find(s => s.id === run.currentStep)
    if (!current || !step) continue
    const recipients = step.kind === 'customer_review' ? [String(order.customer)] : users.filter(user =>
      user.active !== false && hasStaffPermission({ ...user, collection: 'users' }, 'work.manage') &&
      (user.id === order.reviewer || user.role === 'admin')).map(user => String(user.id))
    const events = [
      ...(current.status === 'waiting_approval' ? ['workflow_waiting' as const] : []),
      ...(workflowOverdue(run, now) ? ['workflow_overdue' as const] : []),
    ]
    for (const event of events) for (const recipient of new Set(recipients)) {
      const payload = notificationContent(event, String(order.code))
      if (step.kind !== 'customer_review') payload.href = '#/admin/viec/' + encodeURIComponent(String(order.code))
      result.push({ event, job: `workflow:${order.id}:${run.templateVersion}:${step.id}:${current.attempt}`, recipient, payload })
    }
  }
  return result
}
