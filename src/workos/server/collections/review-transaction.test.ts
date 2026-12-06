import { describe, expect, it } from 'vitest'
import { planReviewTransaction, type ReviewCommand, type ReviewDocument } from './review-transaction'
import type { ReviewRound } from './review-round-policy'

const stamp = '2026-12-04T12:00:00.000Z'
const order: ReviewDocument = { id: 'o1', customer: 'c1', status: 'active', version: 1, jobState: 'client_review', total: 100, paid: 50, includedRevisions: 1, extraRevisions: 0, usedRevisions: 0, events: [] }
const round: ReviewRound = { id: 'review-o1-1-client', order: 'o1', version: 1, stage: 'client', status: 'pending', dueAt: null }
const decide = (decision: 'approved' | 'approved_with_changes' | 'changes_requested', note = ''): ReviewCommand => ({ operation: 'decide', actor: 'c1', decision, note, expected: { ...round } })
const run = (command: ReviewCommand, o = order, r: ReviewRound = round, rounds: ReviewRound[] = [r]) => planReviewTransaction(o, rounds, r, command, stamp)

describe('review transaction writes', () => {
  it('publishes one decision, event and revision for repeated same decisions', () => {
    const first = run(decide('changes_requested'))
    const next = first.writes.find(w => w.collection === 'orders')!.data
    expect(next.usedRevisions).toBe(1)
    expect(next.jobState).toBe('revision_requested')
    expect(next.events).toHaveLength(2)
    const replay = run(decide('changes_requested'), next, first.round)
    expect(replay.writes).toEqual([])
    expect(() => run(decide('approved'), next, first.round)).toThrow('quyết định khác')
  })
  it('requires a note and stages the minor comment with the decision and order', () => {
    expect(() => run(decide('approved_with_changes'))).toThrow('cần có góp ý')
    const result = run(decide('approved_with_changes', 'Sửa màu'), { ...order, usedRevisions: 1 })
    expect(result.writes.map(w => w.collection)).toEqual(['payments', 'review-comments', 'review-rounds', 'orders'])
    expect(result.writes[1].data).toMatchObject({ round: round.id, text: 'Sửa màu' })
    const next = result.writes.at(-1)!.data
    expect(next).toMatchObject({ usedRevisions: 1, jobState: 'accepted', status: 'awaiting_final' })
    expect(result.round.minorChangesStatus).toBe('pending_studio')
    expect(run(decide('approved_with_changes', 'Retry'), next, result.round).writes).toEqual([])
  })
  it('enforces purchased revision limits, but QC rework is free', () => {
    expect(() => run(decide('changes_requested'), { ...order, usedRevisions: 1 })).toThrow('hết lượt sửa')
    const extra = run(decide('changes_requested'), { ...order, usedRevisions: 1, extraRevisions: 1 })
    expect(extra.writes.at(-1)?.data.usedRevisions).toBe(2)
    const qc: ReviewRound = { ...round, id: 'qc', stage: 'internal_qc' }
    const result = run({ ...decide('changes_requested'), expected: { ...qc } }, { ...order, usedRevisions: 1 }, qc)
    expect(result.writes.at(-1)?.data.usedRevisions).toBe(1)
    expect(result.writes.at(-1)?.data.events).toEqual([expect.objectContaining({ internal: true }), expect.objectContaining({ kind: 'commercial_stage', stage: 'production', enteredAt: stamp })])
  })
  it('does not allow a client round before approved QC of the same version', () => {
    const command: ReviewCommand = { operation: 'open', actor: 's1', version: 1, stage: 'client' }
    expect(() => run(command, order, round, [])).toThrow('QC chưa duyệt')
    const qc: ReviewRound = { ...round, id: 'qc', stage: 'internal_qc', status: 'approved' }
    expect(run(command, order, round, [qc]).round).toMatchObject({ id: round.id, status: 'pending' })
    expect(() => run(command, order, round, [{ ...qc, version: 2 }])).toThrow('QC chưa duyệt')
  })
  it('opens a submitted version and QC together and replays with no writes', () => {
    const command: ReviewCommand = { operation: 'open', actor: 's1', version: 2, stage: 'internal_qc', submit: true }
    const result = run(command, { ...order, jobState: 'revision_requested' }, round, [])
    expect(result.writes.at(-1)?.data).toMatchObject({ version: 2, jobState: 'pending_approval' })
    expect(run(command, result.writes.at(-1)!.data, result.round, [result.round]).writes).toEqual([])
    expect(() => run(command, order, round, [])).toThrow('Phiên bản')
  })
  it('rejects stale versions and closed orders without mutating inputs', () => {
    const before = JSON.stringify({ order, round })
    expect(() => run(decide('approved'), { ...order, version: 2 })).toThrow('Phiên bản')
    expect(() => run(decide('approved'), { ...order, status: 'canceled' })).toThrow('Đơn không')
    expect(JSON.stringify({ order, round })).toBe(before)
  })
  it('does not change revision usage on due changes, and replays unchanged due dates', () => {
    const result = run({ operation: 'due', actor: 's1', dueAt: stamp })
    expect(result.writes.at(-1)?.data.usedRevisions).toBe(0)
    expect(result.round).toMatchObject({ dueAt: stamp, remindedAt: null })
    expect(run({ operation: 'due', actor: 's1', dueAt: stamp }, order, result.round).writes).toEqual([])
    expect(() => run({ operation: 'due', actor: 's1', dueAt: null }, order, { ...round, status: 'approved' })).toThrow('kết thúc')
  })
  it('records Studio agreement separately, without adding a revision or comment', () => {
    const r: ReviewRound = { ...round, status: 'approved_with_changes', minorChangesStatus: 'pending_studio' }
    const result = run({ operation: 'minor', actor: 's1' }, order, r)
    expect(result.round.minorChangesStatus).toBe('accepted')
    expect(result.writes.map(w => w.collection)).toEqual(['review-rounds', 'orders'])
    expect(result.writes.at(-1)?.data.usedRevisions).toBe(0)
    expect(run({ operation: 'minor', actor: 's1' }, order, result.round).writes).toEqual([])
  })
})
