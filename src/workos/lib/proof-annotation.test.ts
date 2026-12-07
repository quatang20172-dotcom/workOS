import { expect, it } from 'vitest'
import { canChangeClientThread, matchesThreadFilter, proofBox, proofFallback, proofPoint, proofUrl, proofWidths, revisionAnnotations } from './proof-annotation'
it('keeps image percentages stable through zoom', () => {
  expect(proofPoint({ x: 60, y: 45 }, { left: 10, top: 20, width: 100, height: 50 })).toEqual({ x: 50, y: 50 })
  expect(proofPoint({ x: 110, y: 70 }, { left: 10, top: 20, width: 200, height: 100 })).toEqual({ x: 50, y: 50 })
  expect(proofBox({ x: 90, y: 80 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20, width: 80, height: 60 })
  expect(proofWidths.mobile).toBe(360)
})
it('filters states and allows resolve and reopen', () => {
  expect(matchesThreadFilter('fixed', 'open')).toBe(true)
  expect(matchesThreadFilter('resolved', 'open')).toBe(false)
  expect(canChangeClientThread('open', 'resolved')).toBe(true)
  expect(canChangeClientThread('resolved', 'open')).toBe(true)
  expect(canChangeClientThread('open', 'fixed')).toBe(false)
})
it('converts annotations without losing website context', () => {
  const proof = { preset: 'mobile' as const, viewportWidth: 360, scrollY: 200, pageUrl: 'https://example.com/path' }
  expect(revisionAnnotations([{ text: ' fix ', proof, region: { x: 10, y: 20, width: 30, height: 40 } }, { text: ' ' }])).toEqual([{ text: 'fix', proof, region: { width: 30, height: 40 } }])
})
it('permits fallback even after iframe load and rejects unsafe URLs', () => {
  expect(proofFallback('loaded', true)).toBe(true)
  expect(proofFallback('error', false)).toBe(true)
  expect(proofUrl('javascript:alert(1)')).toBeUndefined()
  expect(proofUrl('https://example.com/path?q=1')).toBe('https://example.com/path?q=1')
})

it('validates bounded vector data and generates smooth SVG without accepting raw markup', async () => {
  const { validProofShape, proofPath, proofColors } = await import('./proof-annotation')
  const shape = { tool: 'pen', color: proofColors[0], stroke: 2, points: [{ x: 0, y: 100 }, { x: 50, y: 25 }, { x: 100, y: 0 }] }
  expect(validProofShape(shape)).toBe(true)
  expect(proofPath(shape.points)).toContain('Q 50 25 75 12.5')
  for (const patch of [{ color: 'url(javascript:evil)' }, { stroke: Infinity }, { points: [{ x: NaN, y: 2 }] }, { points: Array(501).fill({ x: 1, y: 2 }) }, { tool: 'text', label: '' }]) expect(validProofShape({ ...shape, ...patch })).toBe(false)
  expect(proofPath([])).toBe('')
})
it('derives full-page position, frame visibility and accepts http page URLs', async () => {
  const { captureContext, visibleAtTime, proofPageUrl, validProofShape } = await import('./proof-annotation')
  expect(captureContext({ pageUrl: 'https://a.vn/', preset: 'desktop', viewportWidth: 1280, width: 1280, height: 6400 }, 25)).toMatchObject({ scrollY: 1600, fullPage: true, imageHeight: 6400 })
  expect(visibleAtTime({ timeSec: 3 }, 3.6)).toBe(true)
  expect(visibleAtTime({ timeSec: 3 }, 4)).toBe(false)
  expect(visibleAtTime({ timeSec: 3, endSec: 6 }, 5.5)).toBe(true)
  expect(visibleAtTime({}, 0)).toBe(false)
  expect(proofPageUrl('http://shop.vn/a')).toBe('http://shop.vn/a')
  expect(proofPageUrl('ftp://shop.vn')).toBeUndefined()
  expect(validProofShape({ tool: 'rect', color: '#2563eb', stroke: 2, points: [{ x: 1, y: 1 }, { x: 5, y: 5 }] })).toBe(true)
})
