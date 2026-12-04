import { expect, it } from 'vitest'
import { validateReviewTimecode } from './review-timecode'
import { sortReviewTimecodes } from '@/workos/lib/review-timecode'
import { ReviewComments } from './ReviewComments'
import type { Req } from '../payload-lite'

const asset = { id: 'v1', order: 'o1', version: 2, kind: 'preview', mimeType: 'video/mp4', durationSec: 12 }
const comment = { kind: 'timecode', assetId: 'v1', timeSec: 3, endSec: 8 }
it('accepts zero, the exact duration, intervals and unknown duration', () => {
  for (const timeSec of [0, 12]) expect(() => validateReviewTimecode({ ...comment, timeSec, endSec: undefined }, asset, 'o1', 2)).not.toThrow()
  expect(() => validateReviewTimecode(comment, asset, 'o1', 2)).not.toThrow()
  expect(() => validateReviewTimecode({ ...comment, timeSec: 100, endSec: undefined }, { ...asset, durationSec: undefined }, 'o1', 2)).not.toThrow()
})
it('rejects missing, negative, infinite, reversed and out-of-duration times', () => {
  for (const patch of [{ timeSec: undefined }, { timeSec: -1 }, { timeSec: NaN }, { timeSec: Infinity }, { endSec: -1 }, { endSec: Infinity }, { endSec: 2 }, { endSec: 13 }, { timeSec: 13, endSec: undefined }]) {
    expect(() => validateReviewTimecode({ ...comment, ...patch }, asset, 'o1', 2)).toThrow()
  }
})
it('rejects other orders, versions, original files and non-video assets', () => {
  for (const patch of [{ order: 'o2' }, { version: 1 }, { kind: 'original' }, { mimeType: 'image/png' }, { id: 'v2' }]) {
    expect(() => validateReviewTimecode(comment, { ...asset, ...patch }, 'o1', 2)).toThrow()
  }
  expect(() => validateReviewTimecode(comment, undefined, 'o1', 2)).toThrow()
  expect(() => validateReviewTimecode({ kind: 'pin', timeSec: 0 })).toThrow()
  expect(() => validateReviewTimecode({ kind: 'pin' })).not.toThrow()
})
it('sorts timecodes numerically and stably, preserving legacy comments', () => {
  const input = [{ id: 'note' }, { id: 'late', timeSec: 10 }, { id: 'zero', timeSec: 0 }, { id: 'same', timeSec: 10 }, { id: 'pin' }]
  expect(sortReviewTimecodes(input).map(c => c.id)).toEqual(['zero', 'late', 'same', 'note', 'pin'])
  expect(input[0].id).toBe('note')
})
it('keeps customer time, video and round immutable when replying', async () => {
  const originalDoc = { ...comment, order: 'o1', version: 2, customer: 'c1', round: 'r1', x: 25, y: 50, text: 'Change this', replies: [] }
  const req = { user: { collection: 'users', role: 'customer', id: 'c1' }, context: { trustedReviewReply: true }, payload: { findByID: async () => asset } } as unknown as Req
  const result = await ReviewComments.hooks!.beforeChange![0]({ operation: 'update', originalDoc, req, data: { timeSec: 11, endSec: 12, assetId: 'v2', round: 'r2', replies: [{ from: 'client', text: 'Thanks', sentAt: '2026-12-04T00:00:00Z' }] } })
  expect(result).toMatchObject({ timeSec: 3, endSec: 8, assetId: 'v1', round: 'r1' })
})
it('uses existing owner/staff scopes for timecode reads and writes', async () => {
  const req = { user: { collection: 'users', role: 'customer', id: 'c2' } } as Req
  expect(await ReviewComments.access!.read!({ req })).toEqual({ customer: { equals: 'c2' } })
  expect(await ReviewComments.access!.update!({ req })).toEqual({ customer: { equals: 'c2' } })
  req.user = { collection: 'users', role: 'specialist', id: 's1', permissions: ['work.read'] }
  expect(await ReviewComments.access!.read!({ req })).toBe(true)
  expect(await ReviewComments.access!.update!({ req })).toBe(false)
  req.user.permissions = ['work.manage']
  expect(await ReviewComments.access!.update!({ req })).toBe(true)
})
