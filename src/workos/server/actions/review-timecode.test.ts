import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), findGlobal: vi.fn(), listReviewRounds: vi.fn(), decideReviewRound: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('./reviewRounds', () => ({ listReviewRounds: m.listReviewRounds, decideReviewRound: m.decideReviewRound }))
import { persistReviewBatch } from './review'
import { getAppSnapshot } from './snapshot'
import { matches } from '../payload-lite'

type Stored = { id: string; order: string; version: number; timeSec?: number; [key: string]: unknown }
let comments: Stored[]
const order = { id: 'o1', customer: 'c1', code: 'AIS-1', version: 2, includedRevisions: 2, extraRevisions: 0, usedRevisions: 0, jobState: 'client_review', status: 'active', total: 100, paid: 50 }
const asset = { id: 'v1', order: 'o1', version: 2, kind: 'preview', mimeType: 'video/mp4', durationSec: 12 }
const annotation = { id: 1, x: 25, y: 50, text: 'Change color', kind: 'timecode' as const, timeSec: 3, assetId: 'v1' }
const input = (annotations = [annotation]): Parameters<typeof persistReviewBatch>[0] => ({ order: { code: 'AIS-1', serviceCode: 'video', brand: 'Brand', brief: 'Brief', total: 100, includedRevisions: 2, dueAt: '2026-12-06', version: 2 }, annotations })

beforeEach(() => {
  vi.resetAllMocks()
  comments = []
  m.currentUser.mockResolvedValue({ id: 'c1', collection: 'users', role: 'customer', active: true })
  m.listReviewRounds.mockResolvedValue([{ id: 'r1', version: 2, stage: 'client', status: 'pending' }])
  m.decideReviewRound.mockResolvedValue({})
  m.findGlobal.mockResolvedValue({})
  m.findByID.mockResolvedValue(asset)
  m.find.mockImplementation(async ({ collection, where }: { collection: string; where?: Record<string, unknown> }) => ({ docs: collection === 'orders' ? [order] : collection === 'review-comments' ? comments.filter(c => matches(c, where)) : [] }))
  m.create.mockImplementation(async ({ data }: { data: Omit<Stored, 'id'> }) => {
    const doc = { ...data, id: `c${comments.length + 1}` } as Stored
    comments.push(doc)
    return doc
  })
})
it('creates timecodes on the current round and reads them back chronologically through the scoped snapshot', async () => {
  expect(await persistReviewBatch(input([{ ...annotation, timeSec: 10 }, { ...annotation, id: 2, timeSec: 0 }]))).toEqual({ ok: true })
  expect(comments).toHaveLength(2)
  expect(comments[0]).toMatchObject({ kind: 'timecode', timeSec: 10, assetId: 'v1', round: 'r1', customer: 'c1' })
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ context: { trustedReviewRound: true }, overrideAccess: false }))
  const snapshot = await getAppSnapshot()
  if (!snapshot.authenticated || snapshot.kind !== 'customer') throw new Error('Expected customer snapshot')
  expect(snapshot.orders[0].revisions[0].annots.map(c => c.timeSec)).toEqual([0, 10])
  expect(snapshot.orders[0].revisions[0].annots[1]).toMatchObject({ assetId: 'v1', kind: 'timecode' })
  expect(m.find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'review-comments', user: expect.objectContaining({ id: 'c1' }), overrideAccess: false }))
})
it('does not merge identical text/coordinates from different video seconds, assets or intervals', async () => {
  m.findByID.mockImplementation(async ({ id }: { id: string }) => ({ ...asset, id }))
  const annotations = [{ ...annotation, timeSec: 1 }, { ...annotation, timeSec: 2 }, { ...annotation, timeSec: 1, assetId: 'v2' }, { ...annotation, timeSec: 1, endSec: 4 }]
  expect(await persistReviewBatch(input(annotations))).toEqual({ ok: true })
  expect(comments).toHaveLength(4)
  expect(await persistReviewBatch(input(annotations))).toEqual({ ok: true })
  expect(comments).toHaveLength(4)
})
it('validates all video times before writing and rejects foreign/version-mismatched assets', async () => {
  expect((await persistReviewBatch(input([annotation, { ...annotation, timeSec: 13 }]))).ok).toBe(false)
  expect(m.create).not.toHaveBeenCalled()
  expect(m.decideReviewRound).not.toHaveBeenCalled()
  m.findByID.mockResolvedValue({ ...asset, order: 'o2' })
  expect((await persistReviewBatch(input())).ok).toBe(false)
  m.findByID.mockResolvedValue({ ...asset, version: 1 })
  expect((await persistReviewBatch(input())).ok).toBe(false)
  expect(m.create).not.toHaveBeenCalled()
})
it('accepts missing duration metadata but keeps nonnegative validation', async () => {
  m.findByID.mockResolvedValue({ ...asset, durationSec: undefined })
  expect((await persistReviewBatch(input([{ ...annotation, timeSec: 100 }]))).ok).toBe(true)
  expect((await persistReviewBatch(input([{ ...annotation, timeSec: -1 }]))).ok).toBe(false)
})
it('denies anonymous, inactive, staff and inaccessible orders before creating comments', async () => {
  for (const user of [null, { collection: 'users', role: 'customer', active: false }, { collection: 'users', role: 'specialist' }]) {
    m.currentUser.mockResolvedValue(user)
    expect((await persistReviewBatch(input())).ok).toBe(false)
  }
  m.currentUser.mockResolvedValue({ id: 'c2', collection: 'users', role: 'customer' })
  m.find.mockResolvedValue({ docs: [] })
  expect((await persistReviewBatch(input())).ok).toBe(false)
  expect(m.create).not.toHaveBeenCalled()
})
it('rejects stale versions and missing client rounds', async () => {
  expect((await persistReviewBatch({ ...input(), order: { ...input().order, version: 1 } })).ok).toBe(false)
  m.listReviewRounds.mockResolvedValue([])
  expect((await persistReviewBatch(input())).ok).toBe(false)
  expect(m.create).not.toHaveBeenCalled()
})
