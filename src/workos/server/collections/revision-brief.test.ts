import { expect, it } from 'vitest'
import { briefThreadIds, revisionBrief, REVISION_BRIEF_PREFIX } from './revision-brief'
it('includes open annotations, vector context and replies only from the selected version', () => {
  const comment = { id: 'c1', version: 2, assetId: 'image', kind: 'pin', x: 10, y: 20, text: 'Fix', region: { proof: { shape: { tool: 'pen', points: [{ x: 10, y: 20 }], color: '#2563eb' } } }, replies: [{ text: 'Reply' }] }
  const brief = revisionBrief('AIS-1', 2, [comment, { ...comment, id: 'old', version: 1 }, { ...comment, id: 'done', status: 'resolved' }])
  expect(brief.annotations).toHaveLength(1)
  expect(brief.annotations[0]).toMatchObject({ thread: 'c1', shapeType: 'pen', position: { x: 10, y: 20 }, replies: [{ text: 'Reply' }] })
  const input = `Thương hiệu:\nbrand\nBrief:\n${REVISION_BRIEF_PREFIX}${JSON.stringify(brief)}\nInstructions`
  expect(briefThreadIds(input, 'AIS-1', 2)).toEqual(['c1'])
  expect(briefThreadIds(input, 'OTHER', 2)).toEqual([])
  expect(briefThreadIds(input, 'AIS-1', 3)).toEqual([])
  expect(briefThreadIds(REVISION_BRIEF_PREFIX + 'invalid', 'AIS-1', 2)).toEqual([])
})
