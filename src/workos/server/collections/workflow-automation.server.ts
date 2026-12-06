import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { workflowRunSchema } from '@/workos/lib/workflow'
import { applyWorkflowAutomations } from './workflow-automation-policy'
import { readWorkflowDocument, serializeWorkflow, writeWorkflowDocument } from './workflow-storage.server'

type Row = Record<string, unknown>
/** Called by the existing outbox worker before deriving candidates. CAS protects concurrent commands. */
export async function reconcileWorkflowAutomations(documents: Row[], orders: Row[], users: Row[], now: number): Promise<Row[]> {
  const reviewers = users.filter(u => u.active !== false && hasStaffPermission({ ...u, collection: 'users' }, 'approvals.manage')).map(u => String(u.id))
  const result: Row[] = []
  for (const document of documents) {
    const order = orders.find(o => String(o.id) === String(document.order))
    if (!order || !['active', 'awaiting_final'].includes(String(order.status)) || order.jobState === 'on_hold') { result.push(document); continue }
    const updated = await serializeWorkflow(async () => {
      const id = 'order:' + order.id
      const current = await readWorkflowDocument(id)
      const parsed = workflowRunSchema.safeParse(current?.run)
      if (!current || !parsed.success) return document
      const next = applyWorkflowAutomations(parsed.data, now, reviewers)
      if (next.revision === parsed.data.revision) return current
      const value = { ...current, run: next }
      await writeWorkflowDocument(id, current, value)
      return value
    })
    result.push(updated)
  }
  return result
}
