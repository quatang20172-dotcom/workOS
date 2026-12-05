import { evaluateWorkflowRules } from './workflow-automation-policy'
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
    for (const rule of evaluateWorkflowRules(run, now)) {
      if (rule.action === 'auto_start_next') continue
      const recipients = rule.action === 'notify_customer' ? [String(order.customer)] : users.filter(user =>
        user.active !== false && hasStaffPermission({ ...user, collection: 'users' }, 'work.read') &&
        (user.id === order.reviewer || rule.action === 'escalate' && user.role === 'admin')).map(user => String(user.id))
      const event = rule.event === 'overdue' ? 'workflow_overdue' as const : 'workflow_waiting' as const
      for (const recipient of new Set(recipients)) {
        const payload = notificationContent(event, String(order.code))
        if (rule.event === 'completed') {
          payload.text = `Đơn ${order.code} vừa hoàn tất một bước. Bạn có thể xem tiến độ.`
          payload.templateData = { order_code: String(order.code), message: payload.text }
        }
        if (rule.action !== 'notify_customer') payload.href = '#/admin/viec/' + encodeURIComponent(String(order.code))
        result.push({ event, job: `workflow-rule:${order.id}:${run.templateVersion}:${rule.id}:${rule.stepId}:${rule.attempt}`, recipient, payload })
      }
    }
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
