import { describe, expect, it } from 'vitest'
import { buildPipeline, commercialHistory, recordCommercialStage } from './pipeline-policy'
import { planReviewTransaction, type ReviewDocument } from './review-transaction'
import type { ReviewRound } from './review-round-policy'

const enteredAt = '2026-12-01T00:00:00.000Z'
const stamp = '2026-12-04T00:00:00.000Z'
const now = Date.parse('2026-12-06T00:00:00.000Z')
const order = { id: 'o', code: 'AIS-1', status: 'active', jobState: 'running', createdAt: enteredAt, updatedAt: stamp }

describe('commercial stage evidence', () => {
  it('preserves server history, rejects injected stage entries and ignores unrelated updates', () => {
    const events = recordCommercialStage(undefined, order, enteredAt)
    const original = { ...order, events }
    const before = JSON.stringify(original)
    const updated = recordCommercialStage(original, { events: [{ kind: 'commercial_stage', stage: 'delivered' }, { text: 'Note' }] }, stamp)
    expect(updated).toEqual([{ text: 'Note' }, ...events])
    expect(JSON.stringify(original)).toBe(before)
    const review = recordCommercialStage(original, { jobState: 'client_review' }, stamp)
    expect(commercialHistory({ events: review })).toEqual([{ stage: 'production', enteredAt }, { stage: 'review', enteredAt: stamp }])
  })
  it('uses the last actual visit for aging and keeps legacy quote ages estimated', () => {
    const events = recordCommercialStage({ ...order, jobState: 'client_review', events: recordCommercialStage(undefined, order, enteredAt) }, { jobState: 'running' }, stamp)
    const cards = buildPipeline([{ ...order, events }], [{ id: 'q', status: 'sent', createdAt: enteredAt }], [], [], [], now)
    expect(cards.find(c => c.id === 'order:o')).toMatchObject({ commercialAgeDays: 2, commercialAgeEstimated: false })
    expect(cards.find(c => c.id === 'quote:q')).toMatchObject({ stage: 'quoted', commercialAgeDays: 5, commercialAgeEstimated: true })
    const draft = buildPipeline([], [{ id: 'draft', status: 'draft', createdAt: enteredAt }], [], [], [], now)[0]
    expect(draft.history?.[0]).toMatchObject({ stage: 'new', estimated: true })
  })
  it('ignores malformed and inherited stage names in stored JSON', () => {
    expect(commercialHistory({ events: [null, 'bad', { kind: 'commercial_stage', stage: 'toString', enteredAt }, { kind: 'commercial_stage', stage: 'review', enteredAt: 'invalid' }] })).toEqual([])
  })
  it('includes only requested chat work and active shared briefs, with real links and no made-up value', () => {
    const cards = buildPipeline([], [], [
      { kind: 'shared_brief', active: true, customer: 'c', service: 's', brief: 'Shared', createdAt: enteredAt },
      { kind: 'shared_brief', active: false, customer: 'other', service: 's', brief: 'Hidden' },
    ], [], [], now, [], [
      { id: 'r', status: 'requested', title: 'Chat request', conversation: 'chat/id', createdAt: enteredAt },
      { id: 'done', status: 'delivered' },
    ])
    expect(cards).toHaveLength(2)
    expect(cards.every(c => c.stage === 'new' && c.value === 0 && !c.production && c.blocked)).toBe(true)
    expect(cards.find(c => c.id === 'request:r')?.href).toBe('#/admin/hop-thu/chat%2Fid/r')
    expect(cards.find(c => c.id.startsWith('brief:'))?.draftBrief).toBe('Shared')
  })
})

describe('review transaction history', () => {
  const reviewOrder: ReviewDocument = { ...order, customer: 'c', version: 1, total: 100, paid: 50, includedRevisions: 2, events: recordCommercialStage(undefined, order, enteredAt) }
  const qc: ReviewRound = { id: 'qc', order: 'o', version: 1, stage: 'internal_qc', status: 'approved' }
  it('records entering review and final payment in the same atomic write set, without replay duplicates', () => {
    const opened = planReviewTransaction(reviewOrder, [qc], undefined, { operation: 'open', actor: 'u', stage: 'client', version: 1 }, stamp)
    const pending = opened.writes.find(w => w.collection === 'orders')!.data
    expect(commercialHistory(pending).at(-1)).toEqual({ stage: 'review', enteredAt: stamp })
    const decided = planReviewTransaction(pending, [opened.round], opened.round, { operation: 'decide', actor: 'c', decision: 'approved', expected: { ...opened.round } }, stamp)
    const final = decided.writes.find(w => w.collection === 'orders')!.data
    expect(commercialHistory(final).map(e => e.stage)).toEqual(['production', 'review', 'final'])
    expect(planReviewTransaction(final, [decided.round], decided.round, { operation: 'decide', actor: 'c', decision: 'approved' }, stamp).writes).toEqual([])
  })
})
