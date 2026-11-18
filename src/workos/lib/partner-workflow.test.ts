import { expect, it } from 'vitest'
import { assignmentTerms, nextDelivery, partnerAmount } from './partner-workflow'
import type { PartnerOffer } from './modules'

it('locks the assigned payout when a profile share changes', () => {
  const terms = assignmentTerms({ budget: 1000000 }, { share: .7 }, '2026-11-13T00:00:00Z')
  expect(partnerAmount({ budget: 1000000, terms } as PartnerOffer, .5)).toBe(700000)
})
it('retains every delivery including a legacy first version', () => {
  const first = { url: 'https://example.com/v1', note: 'first', at: '2026-11-13T00:00:00Z' }
  const second = nextDelivery({ delivery: first } as PartnerOffer, 'https://example.com/v2', 'second', '2026-11-14T00:00:00Z')
  expect(second.deliveries).toHaveLength(2)
  expect(second.deliveries[0].url).toBe(first.url)
  expect(second.delivery.version).toBe(2)
})