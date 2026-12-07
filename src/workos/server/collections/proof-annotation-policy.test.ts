import { expect, it } from 'vitest'
import { validateProofAnnotation } from './proof-annotation-policy'
const asset = { id: 'image', order: 'order', version: 1, kind: 'preview', mimeType: 'image/png' }
const proof = { preset: 'mobile' as const, viewportWidth: 360, scrollY: 200, pageUrl: 'https://example.com/path' }
const comment = { kind: 'region', x: 10, y: 20, assetId: 'image', region: { width: 30, height: 40, proof } }
it('accepts scoped images, bounded geometry and website context', () => {
  expect(() => validateProofAnnotation(comment, asset, 'order', 1)).not.toThrow()
})
it('rejects a foreign order, old version, originals and invalid geometry', () => {
  for (const change of [{ order: 'other' }, { version: 2 }, { kind: 'original' }]) expect(() => validateProofAnnotation(comment, { ...asset, ...change }, 'order', 1)).toThrow()
  expect(() => validateProofAnnotation({ ...comment, x: 90 }, asset, 'order', 1)).toThrow()
  expect(() => validateProofAnnotation({ ...comment, y: NaN }, asset, 'order', 1)).toThrow()
})
it('rejects forged presets, unsafe website URLs and nonimage attachments', () => {
  for (const patch of [{ viewportWidth: 500 }, { pageUrl: 'javascript:alert(1)' }, { scrollY: -1 }, { attachment: 'data:text/html;base64,AAAA' }]) expect(() => validateProofAnnotation({ ...comment, region: { ...comment.region, proof: { ...proof, ...patch } } }, asset, 'order', 1)).toThrow()
})
it('rejects invalid nested vector geometry before a comment is persisted', () => {
  const shape = { tool: 'arrow' as const, color: '#2563eb', stroke: 2, points: [{ x: 0, y: 100 }, { x: 99, y: 1 }] }
  expect(() => validateProofAnnotation({ ...comment, region: { ...comment.region, proof: { ...proof, shape } } }, asset, 'order', 1)).not.toThrow()
  expect(() => validateProofAnnotation({ ...comment, region: { ...comment.region, proof: { ...proof, shape: { ...shape, points: [{ x: 101, y: 0 }] } } } }, asset, 'order', 1)).toThrow()
})
it('accepts PDF page marks and full-page capture context, rejects pages on images', () => {
  const pdf = { ...asset, id: 'pdf', mimeType: 'application/pdf' }
  expect(() => validateProofAnnotation({ kind: 'pin', x: 5, y: 5, assetId: 'pdf', page: 3 }, pdf, 'order', 1)).not.toThrow()
  expect(() => validateProofAnnotation({ kind: 'pin', x: 5, y: 5, assetId: 'pdf', page: 0 }, pdf, 'order', 1)).toThrow()
  expect(() => validateProofAnnotation({ kind: 'pin', x: 5, y: 5, assetId: 'image', page: 2 }, asset, 'order', 1)).toThrow()
  expect(() => validateProofAnnotation({ ...comment, region: { ...comment.region, proof: { ...proof, pageUrl: 'http://example.com/', fullPage: true, imageHeight: 9000 } } }, asset, 'order', 1)).not.toThrow()
  expect(() => validateProofAnnotation({ ...comment, region: { ...comment.region, proof: { ...proof, imageHeight: -1 } } }, asset, 'order', 1)).toThrow()
})
