import { getPayloadClient } from '@/workos/lib/payload'
import { workflowRunSchema, type WorkflowRun } from '@/workos/lib/workflow'
import { applyClientApproval, awaitsClientApproval } from './workflow-policy'
import { readWorkflowDocument, serializeWorkflow, writeWorkflowDocument } from './workflow-storage.server'

type Row = Record<string, unknown>
const ref = (value: unknown): string => typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id) : ''

/** The approved client round for the order's current version, when the customer's decision is final. */
function approvedClientRound(order: Row, rounds: Row[]) {
  return rounds.find(round => ref(round.order) === String(order.id) && round.stage === 'client' && round.version === order.version &&
    (round.status === 'approved' || (round.status === 'approved_with_changes' && round.minorChangesStatus === 'accepted')))
}

/**
 * Brings the order workflow in line with the review rounds: once the customer approved the current
 * version (in the Duyệt tab, via the review link, or once Studio accepted the minor changes), the
 * "Khách duyệt" step is done and the order moves on to "Giao". Idempotent; returns whether it wrote.
 * Pass the already-loaded order to skip its lookup.
 */
export async function syncWorkflowWithClientApproval(orderId: string, loadedOrder?: Row, loadedRun?: WorkflowRun): Promise<boolean> {
  let peeked = loadedRun
  if (!peeked) {
    const peek = await readWorkflowDocument('order:' + orderId)
    const parsed = peek && workflowRunSchema.safeParse(peek.run)
    if (!parsed || !parsed.success) return false
    peeked = parsed.data
  }
  if (!awaitsClientApproval(peeked)) return false
  const payload = await getPayloadClient()
  const order = loadedOrder ?? await payload.findByID({ collection: 'orders', id: orderId, overrideAccess: true, depth: 0 }).catch(() => null) as Row | null
  if (!order || ['canceled', 'awaiting_deposit'].includes(String(order.status))) return false
  const rounds = (await payload.find({ collection: 'review-rounds', where: { order: { equals: orderId }, stage: { equals: 'client' }, version: { equals: order.version } }, overrideAccess: true, depth: 0, limit: 0 })).docs as Row[]
  const round = approvedClientRound(order, rounds)
  if (!round) return false
  return serializeWorkflow(async () => {
    const doc = await readWorkflowDocument('order:' + orderId)
    if (!doc) return false
    const next = applyClientApproval(workflowRunSchema.parse(doc.run), { version: Number(round.version), actor: String(round.decidedBy ?? ref(order.customer) ?? '') || 'customer' }, new Date().toISOString())
    if (!next) return false
    await writeWorkflowDocument('order:' + orderId, doc, { ...doc, order: orderId, run: next })
    return true
  })
}

/** Fire-and-forget variant for decision endpoints: the decision is already committed; a lost race is healed on the next workflow read. */
export function syncWorkflowAfterDecision(orderId: string, order?: Row) {
  void syncWorkflowWithClientApproval(orderId, order).catch(error => console.error('[workos] Workflow sync after client approval failed; it retries on the next workflow read.', error))
}
