import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { getRequestIP } from '@tanstack/react-start/server'
import type { getPayloadClient } from '@/workos/lib/payload'
import { APIError } from '../payload-lite'
import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'
import { acceptanceHash, acceptanceTimeZone, acceptsCurrentRound, finalizedAcceptance, type AcceptanceSnapshot } from './review-acceptance-policy'
import type { ReviewRound } from './review-round-policy'

type Order = { id: string; code: string; version: number; customer: string; status: string; jobState: string; brand?: string; brief?: string }
type Asset = { id: string; order: string; version: number; filename?: string; label?: string; kind: string }
type RoundRow = ReviewRound & Record<string, unknown>
type Approval = { customerName: string; approver: AcceptanceSnapshot['approver']; decision: AcceptanceSnapshot['decision']; note: string }

function captureIpHash() {
  try {
    const ip = getRequestIP({ xForwardedFor: process.env.TRUST_PROXY === 'true' })?.trim() ?? ''
    return isIP(ip) ? createHmac('sha256', randomBytes(32)).update(ip).digest('hex') : null
  } catch {
    return null
  }
}

async function prepareAcceptance(
  payload: Awaited<ReturnType<typeof getPayloadClient>>, order: Order, round: RoundRow,
  approval: Approval,
) {
  if (!acceptsCurrentRound(order, round)) throw new APIError('Vòng duyệt không còn nhận phản hồi.', 409)
  const ipHash = captureIpHash()
  const [assets, settings] = await Promise.all([
    payload.find({ collection: 'order-assets', where: { and: [{ order: { equals: order.id } }, { version: { equals: round.version } }] }, overrideAccess: true, depth: 0, limit: 0, sort: 'id' }),
    payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 }),
  ])
  const deliverables: AcceptanceSnapshot['deliverables'] = (assets.docs as Asset[]).flatMap(asset => {
    if (String(asset.order) !== String(order.id) || asset.version !== round.version || (asset.kind !== 'preview' && asset.kind !== 'original')) return []
    return [{ filename: asset.filename || asset.label || 'Tệp không có tên', kind: asset.kind, version: asset.version }]
  })
  const approvedAt = new Date().toISOString()
  const snapshot: AcceptanceSnapshot = {
    schemaVersion: 2, nonce: randomUUID(), orderId: String(order.id), orderCode: order.code, roundId: round.id, roundNumber: round.version,
    customer: { name: approval.customerName || 'Khách hàng', brand: order.brand ?? '', accountId: String(order.customer) },
    studio: { name: settings.businessName?.trim() || settings.studioName?.trim() || 'AI Studio', taxId: settings.taxId?.trim() || null },
    decision: approval.decision, approver: approval.approver, approvedAt, timeZone: acceptanceTimeZone, note: approval.note,
    scope: order.brief ?? '', deliverables, ipHash,
  }
  return { acceptance: snapshot, acceptanceHash: acceptanceHash(snapshot) }
}

export async function commitReviewDecision(
  payload: Awaited<ReturnType<typeof getPayloadClient>>, order: Order, round: RoundRow,
  input: { actor: string; decision: Exclude<ReviewRound['status'], 'pending'>; note: string; approval?: Approval; recheck?: () => void },
): Promise<RoundRow> {
  const metadata = input.approval ? await prepareAcceptance(payload, order, round, input.approval) : undefined
  const local = isLocalBackendMode()
  const db = await getBackendAdmin()
  const compare = (previous: RoundRow, next: RoundRow) => db.rpc('workos_compare_document', {
    p_collection: 'review-rounds', p_id: round.id, p_expected: previous, p_next: next,
  })
  const { acceptance, acceptanceHash, ...unstaged } = round
  let expected: RoundRow = round
  const recoverApproval = async () => {
    if (!input.approval) return null
    input.recheck?.()
    const current: RoundRow | null = await payload.findByID({ collection: 'review-rounds', id: round.id, overrideAccess: true, depth: 0 }).catch(() => null)
    const record = current && finalizedAcceptance(current)
    return record && record.snapshot.decision === input.decision && record.snapshot.customer.accountId === input.actor ? current : null
  }
  if (!local && metadata) {
    expected = { ...round, ...metadata, updatedAt: metadata.acceptance.approvedAt }
  } else if (!local && round.status === 'pending' && input.decision === 'changes_requested' && (acceptance !== undefined || acceptanceHash !== undefined)) {
    expected = { ...unstaged, updatedAt: new Date().toISOString() }
  }
  if (expected !== round) {
    input.recheck?.()
    const { data, error } = await compare(round, expected)
    if (error || data !== true) {
      const replay = await recoverApproval()
      if (replay) return replay
      throw new APIError('Vòng duyệt vừa thay đổi. Vui lòng tải lại.', 409)
    }
  }
  try {
    input.recheck?.()
    const { data, error } = await db.rpc('workos_decide_review_round', {
      p_round: round.id, p_expected: expected, p_actor: input.actor, p_decision: input.decision, p_note: input.note,
      ...(metadata && local ? { p_acceptance: metadata } : {}),
    })
    if (error) throw new APIError(error.message, 409)
    return data as RoundRow
  } catch (error) {
    if (!local && metadata) {
      await compare(expected, { ...unstaged, updatedAt: new Date().toISOString() }).catch(() => undefined)
      const replay = await recoverApproval()
      if (replay) return replay
    }
    throw error
  }
}
