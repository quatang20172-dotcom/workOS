import { describe, expect, it } from 'vitest'
import { canOpenClientRound, isReviewOverdue, planReviewDecision, type ReviewRound } from './review-round-policy'

const round: ReviewRound = { id: 'r1', order: 'o1', version: 2, stage: 'client', status: 'pending' }
const client = { isCustomerOwner: true, canApproveQC: false }
const staff = { isCustomerOwner: false, canApproveQC: true }

describe('review decision policy (persistence not implemented)', () => {
  it('denies customer decisions on internal QC even for a replay', () => {
    for (const status of ['pending', 'approved'] as const) {
      expect(() => planReviewDecision({
        round: { ...round, stage: 'internal_qc', status }, actor: client,
        decision: 'approved', remainingRevisions: 2,
      })).toThrow('không có quyền')
    }
  })
  it('requires approved QC for the same order and version', () => {
    expect(canOpenClientRound([], 'o1', 2)).toBe(false)
    for (const status of ['pending', 'changes_requested', 'approved_with_changes'] as const) {
      expect(canOpenClientRound([{ ...round, stage: 'internal_qc', status }], 'o1', 2)).toBe(false)
    }
    const qc = { ...round, stage: 'internal_qc' as const, status: 'approved' as const }
    expect(canOpenClientRound([qc], 'o1', 2)).toBe(true)
    expect(canOpenClientRound([qc], 'o1', 3)).toBe(false)
    expect(canOpenClientRound([qc], 'o2', 2)).toBe(false)
  })
  it('requires a comment for minor changes and does not charge a revision', () => {
    const input = { round, actor: client, decision: 'approved_with_changes' as const, remainingRevisions: 0 }
    expect(() => planReviewDecision({ ...input, note: '  ' })).toThrow('cần có góp ý')
    expect(planReviewDecision({ ...input, note: ' Sửa màu ' })).toEqual({
      replay: false, revisionDelta: 0, note: 'Sửa màu',
    })
  })
  it('counts only client change requests and enforces remaining revisions', () => {
    const input = { round, actor: client, decision: 'changes_requested' as const, remainingRevisions: 1 }
    expect(planReviewDecision(input).revisionDelta).toBe(1)
    expect(() => planReviewDecision({ ...input, remainingRevisions: 0 })).toThrow('hết lượt sửa')
    expect(planReviewDecision({ ...input, round: { ...round, stage: 'internal_qc' }, actor: staff }).revisionDelta).toBe(0)
    expect(planReviewDecision({ ...input, decision: 'approved', remainingRevisions: 0 }).revisionDelta).toBe(0)
  })
  it('plans no additional charge on replay and rejects conflicting decisions', () => {
    const input = { round: { ...round, status: 'changes_requested' as const }, actor: client, remainingRevisions: 0 }
    expect(planReviewDecision({ ...input, decision: 'changes_requested' })).toMatchObject({ replay: true, revisionDelta: 0 })
    expect(() => planReviewDecision({ ...input, decision: 'approved' })).toThrow('quyết định khác')
    expect(() => planReviewDecision({ ...input, actor: staff, decision: 'changes_requested' })).toThrow('không có quyền')
  })
  it('derives overdue only for pending rounds with a valid past due date', () => {
    const now = Date.parse('2026-12-04T12:00:00Z')
    expect(isReviewOverdue({ ...round, dueAt: '2026-12-04T11:59:59Z' }, now)).toBe(true)
    for (const dueAt of [undefined, 'invalid', '2026-12-04T12:00:00Z', '2026-12-05T12:00:00Z']) {
      expect(isReviewOverdue({ ...round, dueAt }, now)).toBe(false)
    }
    expect(isReviewOverdue({ ...round, status: 'approved', dueAt: '2026-12-01T00:00:00Z' }, now)).toBe(false)
  })
})
