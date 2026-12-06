import { recordCommercialStage } from './pipeline-policy'
import { acceptsCurrentRound, finalizedAcceptance } from './review-acceptance-policy'
import { canOpenClientRound, planReviewDecision, type ReviewRound, type ReviewStage, type ReviewStatus } from './review-round-policy'

export type ReviewDocument = Record<string, unknown> & { id: string }
export type ReviewWrite = { collection: string; id: string; data: ReviewDocument }
export type ReviewCommand = {
  operation: 'open' | 'decide' | 'due' | 'minor'
  actor: string
  version?: number
  stage?: ReviewStage
  submit?: boolean
  expected?: ReviewDocument
  decision?: Exclude<ReviewStatus, 'pending'>
  note?: string
  qrTtlMin?: number
  dueAt?: string | null
  acceptance?: { acceptance?: unknown; acceptanceHash?: unknown }
}

// Pure transaction planner. The adapter publishes all writes together or none.
export function planReviewTransaction(order: ReviewDocument, rounds: ReviewRound[], round: ReviewRound | undefined, command: ReviewCommand, stamp: string): { round: ReviewRound; writes: ReviewWrite[] } {
  const writes: ReviewWrite[] = []
  const originalOrder = order
  const save = (collection: string, data: ReviewDocument) => writes.push({ collection, id: data.id, data: collection === 'orders'
    ? { ...data, events: recordCommercialStage(originalOrder, data, stamp) } : data })
  const events = Array.isArray(order.events) ? order.events : []
  const event = (text: string, r: ReviewRound) => ({ id: `review-${r.id}-${command.operation}-${stamp}`, t: Date.parse(stamp), actor: r.stage === 'internal_qc' ? 'owner' : command.operation === 'decide' ? 'client' : 'owner', actorId: command.actor, text, roundId: r.id, version: r.version, internal: r.stage === 'internal_qc' })
  const active = () => {
    if (['completed', 'canceled', 'awaiting_deposit'].includes(String(order.status))) throw new Error('Đơn không còn nhận duyệt.')
  }
  if (command.operation === 'open') {
    active()
    const version = command.version!
    const stage = command.stage!
    if (!['internal_qc', 'client'].includes(stage)) throw new Error('Vòng duyệt không hợp lệ.')
    const id = `review-${order.id}-${version}-${stage}`
    const existing = rounds.find(r => r.id === id)
    if (existing) return { round: existing, writes }
    if (!Number.isInteger(version) || version < 1 || (command.submit ? version !== Number(order.version ?? 0) + 1 || !['queued', 'assigned', 'running', 'revision_requested'].includes(String(order.jobState)) : version !== Number(order.version))) throw new Error('Phiên bản không còn hiện hành.')
    if (stage === 'client' && !canOpenClientRound(rounds, order.id, version)) throw new Error('QC chưa duyệt phiên bản này.')
    if (command.submit && stage !== 'internal_qc') throw new Error('Bản nháp phải qua QC.')
    round = { id, order: order.id, version, stage, status: 'pending', dueAt: null }
    save('review-rounds', { ...round, createdAt: stamp, updatedAt: stamp })
    save('orders', { ...order, version, jobState: stage === 'internal_qc' ? 'pending_approval' : 'client_review', updatedAt: stamp, events: [...events, event(stage === 'internal_qc' ? 'Mở vòng QC nội bộ' : 'Mở vòng duyệt khách hàng', round)] })
    return { round, writes }
  }
  if (!round || round.order !== order.id) throw new Error('Không tìm thấy vòng duyệt.')
  if (command.operation === 'decide' && !['approved', 'approved_with_changes', 'changes_requested'].includes(command.decision ?? '')) throw new Error('Quyết định không hợp lệ.')
  if (command.operation === 'decide' && round.status !== 'pending') {
    if (round.status === command.decision) return { round, writes }
    throw new Error('Vòng duyệt đã có quyết định khác.')
  }
  if (command.operation === 'minor' && round.minorChangesStatus === 'accepted') return { round, writes }
  if (!(command.operation === 'minor' && order.status === 'completed')) active()
  if (round.version !== Number(order.version)) throw new Error('Phiên bản không còn hiện hành.')
  if (command.operation === 'minor') {
    if (round.status !== 'approved_with_changes' || round.stage !== 'client') throw new Error('Không có sửa nhỏ chờ xác nhận.')
    round = { ...round, minorChangesStatus: 'accepted' }
  } else if (command.operation === 'due') {
    if (command.dueAt != null && !Number.isFinite(Date.parse(command.dueAt))) throw new Error('Hạn phản hồi không hợp lệ.')
    if (round.status !== 'pending') throw new Error('Vòng duyệt đã kết thúc.')
    if ((round.dueAt ?? null) === command.dueAt) return { round, writes }
    round = { ...round, dueAt: command.dueAt, remindedAt: null }
  } else {
    if (!command.expected || command.expected.status !== round.status || (command.expected.dueAt ?? null) !== (round.dueAt ?? null)) throw new Error('Dữ liệu vừa thay đổi. Tải lại trước khi tiếp tục.')
    const planned = planReviewDecision({ round, decision: command.decision!, actor: { isCustomerOwner: round.stage === 'client', canApproveQC: round.stage === 'internal_qc' }, note: command.note, remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0) })
    const accepting = command.acceptance
    if (accepting && !acceptsCurrentRound({ id: order.id, status: String(order.status), jobState: String(order.jobState), version: Number(order.version) }, round)) throw new Error('Vòng duyệt không còn nhận phản hồi.')
    round = { ...round, status: command.decision!, ...(command.decision === 'approved_with_changes' ? { minorChangesStatus: 'pending_studio' as const } : {}), decidedBy: command.actor, decidedAt: stamp, note: planned.note }
    if (accepting) {
      const accepted = finalizedAcceptance({ ...round, acceptance: accepting.acceptance, acceptanceHash: accepting.acceptanceHash })
      if (!accepted || accepted.snapshot.customer.accountId !== order.customer) throw new Error('Biên bản nghiệm thu không hợp lệ.')
      round = { ...round, acceptance: accepted.snapshot, acceptanceHash: accepted.hash } as ReviewRound
    }
    order = { ...order, usedRevisions: Number(order.usedRevisions ?? 0) + planned.revisionDelta,
      jobState: command.decision === 'changes_requested' ? 'revision_requested' : round.stage === 'internal_qc' ? 'pending_approval' : 'accepted',
      ...(round.stage === 'client' && command.decision !== 'changes_requested' ? { status: Number(order.paid) < Number(order.total) ? 'awaiting_final' : 'completed' } : {}) }
    if (round.stage === 'client' && command.decision !== 'changes_requested') {
      if (Number(order.paid) < Number(order.total)) {
        save('payments', { id: `review-final-${round.id}`, reference: `REVIEW-${round.id}`, order: order.id, customer: order.customer, kind: 'final', method: 'qr', amount: Number(order.total) - Number(order.paid), status: 'pending', createdAt: stamp, updatedAt: stamp, expiresAt: new Date(Date.parse(stamp) + (command.qrTtlMin ?? 30) * 60000).toISOString() })
      } else order = { ...order, completedAt: order.completedAt ?? stamp }
    }
    if (command.decision === 'approved_with_changes') {
      save('review-comments', { id: `review-note-${round.id}`, order: order.id, customer: order.customer, version: round.version, round: round.id, assetKey: '0', assetLabel: 'Sửa nhỏ chờ Studio xác nhận', viewport: 'desktop', kind: 'pin', x: 0, y: 0, text: planned.note, authorRole: 'client', status: 'open', replies: [], createdAt: stamp, updatedAt: stamp })
    }
  }
  save('review-rounds', { ...round, updatedAt: stamp })
  save('orders', { ...order, updatedAt: stamp, events: [...events, event(command.operation === 'minor' ? 'Studio chấp thuận sửa nhỏ miễn phí' : command.operation === 'due' ? `Đổi hạn phản hồi: ${command.dueAt ?? 'Không đặt hạn'}` : `Quyết định duyệt: ${round.status}${round.note ? ` · ${round.note}` : ''}`, round)] })
  return { round, writes }
}
