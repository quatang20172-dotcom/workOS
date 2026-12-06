import { expect, it } from 'vitest'
import type { PipelineCard } from './pipeline'
import { pipelineFunnel } from './pipeline-funnel'

const card = (change: Partial<PipelineCard> = {}) => ({ id: 'o', service: 's', createdAt: 1, stage: 'production', history: [
  { stage: 'quoted', enteredAt: '2026-12-01T00:00:00Z' },
  { stage: 'deposit', enteredAt: '2026-12-01T02:00:00Z' },
  { stage: 'production', enteredAt: '2026-12-01T05:00:00Z' },
], ...change }) as unknown as PipelineCard
it('counts observed conversions and completed visits within the selected service cohort', () => {
  const result = pipelineFunnel([card(), card({ id: 'pending', stage: 'quoted', history: [] }), card({ service: 'other' }), card({ createdAt: null })], 's')
  expect(result.find(r => r.stage === 'quoted')).toMatchObject({ reached: 2, converted: 1, conversion: 0.5, averageHours: 2, samples: 1 })
  expect(result.find(r => r.stage === 'deposit')).toMatchObject({ reached: 1, converted: 1, averageHours: 3 })
  expect(result.find(r => r.stage === 'production')?.averageHours).toBeNull()
  expect(pipelineFunnel([card()], 's', 2).every(r => r.reached === 0 && r.conversion === null)).toBe(true)
})
it('never measures inferred quote timestamps or invents skipped stages', () => {
  const c = card()
  c.history![0].estimated = true
  const result = pipelineFunnel([c, card({ stage: 'delivered', history: [] })])
  expect(result.find(r => r.stage === 'quoted')).toMatchObject({ samples: 0, averageHours: null })
  expect(result.find(r => r.stage === 'deposit')?.samples).toBe(1)
  expect(result.find(r => r.stage === 'review')?.reached).toBe(0)
})
it('ignores invalid or backwards timestamps and measures separate re-entry visits', () => {
  const c = card({ history: [
    { stage: 'production', enteredAt: '2026-12-01T00:00:00Z' },
    { stage: 'review', enteredAt: '2026-12-01T02:00:00Z' },
    { stage: 'production', enteredAt: '2026-12-01T03:00:00Z' },
    { stage: 'review', enteredAt: '2026-12-01T09:00:00Z' },
    { stage: 'final', enteredAt: 'invalid' },
  ] })
  expect(pipelineFunnel([c]).find(r => r.stage === 'production')).toMatchObject({ samples: 2, averageHours: 4 })
  expect(pipelineFunnel([card({ history: [{ stage: 'quoted', enteredAt: '2026-12-02' }, { stage: 'deposit', enteredAt: '2026-12-01' }] })]).find(r => r.stage === 'quoted')?.samples).toBe(0)
})
