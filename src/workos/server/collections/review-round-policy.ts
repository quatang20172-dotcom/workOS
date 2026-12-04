export type ReviewStage = 'internal_qc' | 'client'
export type ReviewStatus = 'pending' | 'approved' | 'approved_with_changes' | 'changes_requested'
export type ReviewRound = {
  id: string
  order: string
  version: number
  stage: ReviewStage
  status: ReviewStatus
  decidedBy?: string | null
  decidedAt?: string | null
  note?: string | null
  dueAt?: string | null
  minorChangesStatus?: 'pending_studio' | 'accepted' | null
  remindedAt?: string | null
}

export function isReviewOverdue(round: Pick<ReviewRound, 'status' | 'dueAt'>, now: number) {
  if (round.status !== 'pending' || !round.dueAt) return false
  const due = Date.parse(round.dueAt)
  return Number.isFinite(due) && due < now
}

// Only an unconditional QC approval unlocks the client stage for this version.
export function canOpenClientRound(rounds: ReviewRound[], order: string, version: number) {
  return rounds.some(round => round.order === order && round.version === version &&
    round.stage === 'internal_qc' && round.status === 'approved')
}

type DecisionInput = {
  round: ReviewRound
  decision: Exclude<ReviewStatus, 'pending'>
  actor: { isCustomerOwner: boolean; canApproveQC: boolean }
  note?: string
  remainingRevisions: number
}

// This validates a proposed transition; persistence must use one atomic transaction.
export function planReviewDecision(input: DecisionInput) {
  const { round, actor, decision } = input
  if (round.stage === 'internal_qc' ? !actor.canApproveQC || actor.isCustomerOwner : !actor.isCustomerOwner) {
    throw new Error('Bạn không có quyền quyết định vòng duyệt này.')
  }
  if (round.status !== 'pending') {
    if (round.status === decision) return { replay: true, revisionDelta: 0, note: round.note ?? '' }
    throw new Error('Vòng duyệt đã có quyết định khác.')
  }
  const note = input.note?.trim() ?? ''
  if (note.length > 3000) throw new Error('Ghi chú tối đa 3.000 ký tự.')
  if (decision === 'approved_with_changes' && !note) throw new Error('Duyệt kèm sửa cần có góp ý.')
  if (round.stage === 'internal_qc' && decision === 'approved_with_changes') {
    throw new Error('QC cần duyệt hoặc yêu cầu sửa trước khi gửi khách.')
  }
  const revisionDelta = round.stage === 'client' && decision === 'changes_requested' ? 1 : 0
  if (revisionDelta && (!Number.isFinite(input.remainingRevisions) || input.remainingRevisions <= 0)) {
    throw new Error('Đơn đã hết lượt sửa.')
  }
  return { replay: false, revisionDelta, note }
}
