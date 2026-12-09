import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { APIError } from '../payload-lite'
import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'
import { acceptanceDocument, canReadOrderAcceptance, finalizedAcceptance, isAcceptanceDecision, isAcceptanceHash } from '../collections/review-acceptance-policy'
import { commitReviewDecision } from '../collections/review-acceptance.server'
import { planReviewDecision } from '../collections/review-round-policy'
import { syncWorkflowAfterDecision } from '../collections/workflow-review-sync.server'
import { isReviewOverdue, type ReviewRound } from '../collections/review-round-policy'

async function reviewContext(code: string, acceptance = false) {
  const orderCode = z.string().trim().min(1).max(100).parse(code)
  // The session lookup and the (cached) Payload client are independent: start both together.
  const [user, payload] = await Promise.all([appAuth.currentUser(), getPayloadClient()])
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  const staff = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'work.manage') ||
    hasStaffPermission(user, 'approvals.manage') || (acceptance && hasStaffPermission(user, 'orders.read'))
  if (!staff && user.role !== 'customer') throw new APIError('Bạn không có quyền xem vòng duyệt.', 403)
  // Partner/shop identities are refused before any order lookup; the membership checks run together.
  if (!staff) {
    const memberships = await Promise.all(['partner-memberships', 'shop-memberships', ...(acceptance ? ['agent-memberships'] : [])].map(collection => payload.find({
      collection, where: { userId: { equals: user.id }, active: { equals: true } },
      overrideAccess: true, depth: 0, limit: 1,
    })))
    if (memberships.some(found => found.docs.length)) throw new APIError('Dùng tài khoản khách hàng để xem vòng duyệt.', 403)
  }
  const orders = await payload.find({
    collection: 'orders', where: { code: { equals: orderCode } },
    user, overrideAccess: false, depth: 0, limit: 1,
  })
  const order = orders.docs[0]
  if (!order || (acceptance ? !canReadOrderAcceptance(user, order, staff) : !staff && String(order.customer) !== String(user.id))) {
    throw new APIError('Không tìm thấy đơn hàng.', 404)
  }
  return { user, staff, payload, order }
}

export async function listReviewRounds(code: string): Promise<(ReviewRound & { overdue: boolean })[]> {
  const { payload, order, staff } = await reviewContext(code)
  const result = await payload.find({
    collection: 'review-rounds',
    where: staff ? { order: { equals: order.id } } : {
      and: [{ order: { equals: order.id } }, { stage: { equals: 'client' } }],
    },
    overrideAccess: true, depth: 0, limit: 0, sort: 'version,createdAt',
  })
  const now = Date.now()
  return (result.docs as ReviewRound[]).map(round => ({ ...projectRound(round), overdue: isReviewOverdue(round, now) }))
}

function projectRound(round: ReviewRound): ReviewRound {
  return {
    id: round.id, order: round.order, version: round.version, stage: round.stage,
    status: round.status, decidedBy: round.decidedBy, decidedAt: round.decidedAt,
    note: round.note, minorChangesStatus: round.minorChangesStatus, dueAt: round.dueAt, remindedAt: round.remindedAt,
  }
}

const roundInput = z.object({ code: z.string().trim().min(1).max(100), roundId: z.string().min(1).max(300) })
const canManage = (user: Parameters<typeof hasStaffPermission>[0]) => hasStaffPermission(user, 'work.manage') || hasStaffPermission(user, 'approvals.manage')
async function roundContext(input: z.infer<typeof roundInput>, acceptance = false) {
  // Fetch the round alongside the access check; it is only returned once the order check passes.
  const roundLookup = getPayloadClient().then(payload => payload.findByID({ collection: 'review-rounds', id: input.roundId, overrideAccess: true, depth: 0 })).then(round => round, () => null)
  const [ctx, round] = await Promise.all([reviewContext(input.code, acceptance), roundLookup])
  if (!round || String(round.order) !== String(ctx.order.id)) throw new APIError('Không tìm thấy vòng duyệt.', 404)
  return { ...ctx, round }
}
async function transaction(name: string, args: Record<string, unknown>): Promise<ReviewRound> {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc(name, args)
  if (error) throw new APIError(error.message, 409)
  return projectRound(data as ReviewRound)
}

export async function openReviewRound(input: unknown) {
  const data = z.object({ code: z.string().trim().min(1).max(100), version: z.number().int().min(1), stage: z.enum(['internal_qc', 'client']), submit: z.boolean().optional() }).parse(input)
  const { user, order } = await reviewContext(data.code)
  if (!canManage(user)) throw new APIError('Bạn không có quyền mở vòng duyệt.', 403)
  return transaction('workos_open_review_round', { p_order: order.id, p_version: data.version, p_stage: data.stage, p_actor: user.id, p_submit: data.submit ?? false })
}

export async function decideReviewRound(input: unknown) {
  const data = roundInput.extend({ decision: z.enum(['approved', 'approved_with_changes', 'changes_requested']), note: z.string().trim().max(3000).optional() }).parse(input)
  const { user, order, round, staff, payload } = await roundContext(data)
  const customerOwner = !staff && user.role === 'customer' && String(order.customer) === String(user.id)
  const planned = planReviewDecision({ round: round as ReviewRound, decision: data.decision, note: data.note,
    actor: { isCustomerOwner: customerOwner, canApproveQC: hasStaffPermission(user, 'approvals.manage') },
    remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0) })
  const approval = !planned.replay && round.stage === 'client' && isAcceptanceDecision(data.decision)
    ? { customerName: user.name?.trim() || '', approver: { source: 'account' as const }, decision: data.decision, note: planned.note }
    : undefined
  const decided = await commitReviewDecision(payload, order, round, { actor: user.id, decision: data.decision, note: data.note ?? '', approval })
  if (round.stage === 'client' && isAcceptanceDecision(data.decision)) syncWorkflowAfterDecision(String(order.id))
  return projectRound(decided)
}

export async function setReviewDue(input: unknown) {
  const data = roundInput.extend({ dueAt: z.string().datetime({ offset: true }).nullable() }).parse(input)
  const { user, round } = await roundContext(data)
  if (!canManage(user)) throw new APIError('Bạn không có quyền đặt hạn duyệt.', 403)
  return transaction('workos_set_review_due', { p_round: round.id, p_actor: user.id, p_due: data.dueAt ? new Date(data.dueAt).toISOString() : null })
}

export async function acceptReviewMinorChanges(input: unknown) {
  const data = roundInput.parse(input)
  const { user, round } = await roundContext(data)
  if (!canManage(user)) throw new APIError('Bạn không có quyền chấp thuận sửa nhỏ.', 403)
  const accepted = await transaction('workos_accept_review_changes', { p_round: round.id, p_actor: user.id })
  if (round.stage === 'client') syncWorkflowAfterDecision(String(round.order))
  return accepted
}

export async function listOrderAcceptances(code: string) {
  const { payload, order, user, staff } = await reviewContext(code, true)
  const result = await payload.find({ collection: 'review-rounds', where: { and: [{ order: { equals: order.id } }, { stage: { equals: 'client' } }] }, overrideAccess: true, depth: 0, limit: 0, sort: '-version' })
  return (result.docs as Array<Record<string, unknown>>).flatMap(round => {
    if (round.order !== order.id) return []
    const record = finalizedAcceptance(round)
    if (!record || (!staff && record.snapshot.customer.accountId !== user.id)) return []
    const { roundId, roundNumber, approvedAt } = record.snapshot
    return [{ roundId, roundNumber, approvedAt }]
  })
}

export async function getOrderAcceptance(input: unknown) {
  const { order, round, staff, user } = await roundContext(roundInput.parse(input), true)
  const record = finalizedAcceptance(round)
  if (!record || record.snapshot.orderId !== order.id || (!staff && record.snapshot.customer.accountId !== user.id)) throw new APIError('Không tìm thấy biên bản nghiệm thu.', 404)
  return acceptanceDocument(record)
}

export async function verifyOrderAcceptance(value: unknown): Promise<{ valid: boolean }> {
  if (!isAcceptanceHash(value)) return { valid: false }
  if (isLocalBackendMode()) {
    const payload = await getPayloadClient()
    const rows = await payload.find({ collection: 'review-rounds', where: { acceptanceHash: { equals: value } }, overrideAccess: true, depth: 0, limit: 1 })
    return { valid: rows.docs.some((round: Record<string, unknown>) => finalizedAcceptance(round)?.hash === value) }
  }
  const db = await getBackendAdmin()
  const { data, error } = await db.from('app_docs').select('id,data').eq('collection', 'review-rounds').eq('data->>acceptanceHash', value).maybeSingle()
  if (error) throw new APIError('Không thể kiểm tra mã lúc này. Bạn hãy thử lại.', 503)
  return { valid: !!data && finalizedAcceptance({ ...data.data, id: data.id })?.hash === value }
}
