import { describe, expect, it } from 'vitest'
import { csatGroups, feedbackInput, finalLibraryAsset, needsFeedbackAttention, nextPackages, reorderBrief } from './post-completion-policy'

describe('post-completion policy', () => {
  it('validates stars, trims feedback, and requires explicit portfolio consent', () => {
    expect(feedbackInput.parse({ rating: 5, comment: ' Good ', portfolioConsent: false })).toEqual({ rating: 5, comment: 'Good', portfolioConsent: false })
    for (const rating of [0, 6, 2.5, NaN]) expect(feedbackInput.safeParse({ rating, comment: '', portfolioConsent: false }).success).toBe(false)
    expect(feedbackInput.safeParse({ rating: 5, comment: '' }).success).toBe(false)
    expect(feedbackInput.safeParse({ rating: 5, comment: 'x'.repeat(4001), portfolioConsent: false }).success).toBe(false)
  })
  it('keeps low ratings pending until handled, including the boundary at three', () => {
    const feedback = { rating: 3, comment: '', portfolioConsent: false, submittedAt: '2026-12-05T00:00:00Z' }
    expect(needsFeedbackAttention(feedback)).toBe(true)
    expect(needsFeedbackAttention({ ...feedback, rating: 4 })).toBe(false)
    expect(needsFeedbackAttention({ ...feedback, resolvedAt: feedback.submittedAt })).toBe(false)
    expect(needsFeedbackAttention(null)).toBe(false)
  })
  it('copies only editable brief and brand kit, independently of the old order', () => {
    const order = { brand: 'Brand', brandKit: 'kit', brief: 'Original brief', briefAnswers: { goal: 'Sales', channels: ['web'] }, paid: 100, status: 'completed', feedback: { rating: 5 } }
    const draft = reorderBrief(order, 'logo')
    expect(draft).toEqual({ serviceCode: 'logo', brand: 'Brand', brandKit: 'kit', brief: 'Original brief', briefAnswers: order.briefAnswers })
    draft.briefAnswers.channels.push('social')
    expect(order.briefAnswers.channels).toEqual(['web'])
  })
  it('recommends real active SME services using current prices without catalog fallback', () => {
    const services = [
      { code: 'sme-weekly', name: 'Weekly live', active: true, basePrice: 123 },
      { code: 'sme-sales', name: 'Sales live', active: true, basePrice: 456 },
      { code: 'sme-landing', name: 'Landing', active: true, basePrice: 789 },
      { code: 'invented', name: 'Fake', active: true, basePrice: 1 },
    ]
    expect(nextPackages('logo', services)).toEqual([{ code: 'sme-weekly', name: 'Weekly live', price: 123 }, { code: 'sme-sales', name: 'Sales live', price: 456 }])
    expect(nextPackages('landing', services).map(s => s.code)).toEqual(['sme-sales'])
    expect(nextPackages('sme-landing', services).map(s => s.code)).toEqual(['sme-sales'])
    expect(nextPackages('video', services)).toEqual([])
    expect(nextPackages('logo', services.map(s => ({ ...s, active: false })))).toEqual([])
    expect(nextPackages('logo', [])).toEqual([])
  })
  it('exposes only approved fully paid originals at the final version', () => {
    const order = { id: 'o', status: 'completed', jobState: 'accepted', paid: 100, total: 100, version: 2 }
    const asset = { order: 'o', kind: 'original', version: 2 }
    expect(finalLibraryAsset(order, asset)).toBe(true)
    for (const change of [{ kind: 'preview' }, { order: 'other' }, { version: 1 }, { version: 3 }]) expect(finalLibraryAsset(order, { ...asset, ...change })).toBe(false)
    for (const change of [{ paid: 99 }, { status: 'canceled' }, { jobState: 'qc_review' }, { status: 'awaiting_final' }]) expect(finalLibraryAsset({ ...order, ...change }, asset)).toBe(false)
  })
  it('reports averages with sample counts and an unassigned group', () => {
    const orders = [{ service: 'logo', reviewer: 'r1', feedback: { rating: 5 } }, { service: 'logo', reviewer: 'r2', feedback: { rating: 3 } }, { service: 'post', feedback: { rating: 2 } }, { service: 'post' }]
    expect(csatGroups(orders, 'service')).toEqual([{ key: 'logo', count: 2, average: 4 }, { key: 'post', count: 1, average: 2 }])
    expect(csatGroups(orders, 'reviewer')).toContainEqual({ key: 'unassigned', count: 1, average: 2 })
  })
})
