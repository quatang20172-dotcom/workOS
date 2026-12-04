import { expect, it } from 'vitest'
import { deliveryInput } from './order-delivery'
const input = { code: 'AIS-1', kind: 'preview', label: 'Video draft', upload: { name: 'draft.mp4', type: 'video/mp4', dataUrl: 'data:video/mp4;base64,YQ==' } }
it('accepts optional video duration and rejects invalid metadata', () => {
  expect(deliveryInput.parse(input).durationSec).toBeUndefined()
  expect(deliveryInput.parse({ ...input, durationSec: 12.25 }).durationSec).toBe(12.25)
  expect(deliveryInput.parse({ ...input, durationSec: 0 }).durationSec).toBe(0)
  for (const durationSec of [-1, NaN, Infinity, '12']) expect(deliveryInput.safeParse({ ...input, durationSec }).success).toBe(false)
})
