import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), getRequestIP: vi.fn(), signedUrl: vi.fn(), create: vi.fn(), update: vi.fn(), rpc: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc }), isLocalBackendMode: () => true }))
vi.mock('@tanstack/react-start/server', () => ({ getRequestIP: m.getRequestIP }))
import { finalizedAcceptance } from '../collections/review-acceptance-policy'
import { createReviewLink, revokeReviewLink, getPublicReview, decidePublicReview } from './reviewLinks'
import { signReviewLink } from '../collections/review-link-policy'
import { planReviewTransaction, type ReviewDocument, type ReviewCommand } from '../collections/review-transaction'
import type { ReviewRound } from '../collections/review-round-policy'

let order: ReviewDocument
let round: ReviewDocument
let token: string
const asset = { id: 'video-a', order: 'order-a', version: 1, kind: 'preview', mimeType: 'video/mp4', label: 'Video', durationSec: 10, storagePath: 'private/video' }
const input = () => ({ token, name: 'Khách A', annotations: [{ assetId: asset.id, x: 25, y: 30, timeSec: 0, text: 'Đổi màu' }] })
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('REVIEW_LINK_SECRET', 'test-review-link-secret-with-at-least-32-characters')
  order = { id: 'order-a', code: 'AIS-A', customer: 'customer-a', version: 1, status: 'active', jobState: 'client_review', includedRevisions: 2, extraRevisions: 0, usedRevisions: 0, total: 100, paid: 50, events: [] }
  const signed = signReviewLink('order-a', 'round-a')
  token = signed.token
  round = { id: 'round-a', order: 'order-a', version: 1, stage: 'client', status: 'pending', reviewLink: { nonce: signed.claims.nonce, expires: signed.claims.expires } }
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin', active: true })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [order] : [asset] }))
  m.findByID.mockImplementation(async ({ collection, id }) => {
    if (collection === 'review-rounds' && id === round.id) return structuredClone(round)
    if (collection === 'orders' && id === order.id) return structuredClone(order)
    if (collection === 'order-assets' && id === asset.id) return { ...asset }
    throw new Error('Missing')
  })
  m.getRequestIP.mockReturnValue('192.0.2.123')
  m.findGlobal.mockResolvedValue({ studioName: 'Studio A' })
  m.create.mockResolvedValue({ id: 'comment-a' })
  m.update.mockResolvedValue({ id: 'comment-a' })
  m.signedUrl.mockResolvedValue('https://example.test/signed-preview')
  m.rpc.mockImplementation(async (fn, args) => {
    if (fn === 'workos_compare_document') {
      if (JSON.stringify(round) !== JSON.stringify(args.p_expected)) return { data: false }
      round = args.p_next
      return { data: true }
    }
    if (JSON.stringify(round) !== JSON.stringify(args.p_expected)) return { error: { message: 'Changed' } }
    const result = planReviewTransaction(order, [round as unknown as ReviewRound], round as unknown as ReviewRound, { operation: 'decide', expected: args.p_expected, actor: args.p_actor, decision: args.p_decision, note: args.p_note, acceptance: args.p_acceptance } as unknown as ReviewCommand, new Date().toISOString())
    for (const write of result.writes) {
      if (write.collection === 'orders') order = write.data
      if (write.collection === 'review-rounds') round = write.data
    }
    return { data: result.round, error: null }
  })
})
afterEach(() => vi.unstubAllEnvs())
it('allows anonymous access only to current preview projections, never originals or another job', async () => {
  m.currentUser.mockResolvedValue(null)
  m.find.mockResolvedValue({ docs: [asset, { ...asset, id: 'foreign', order: 'order-b' }, { ...asset, id: 'original', kind: 'original' }, { ...asset, id: 'old', version: 0 }] })
  const result = await getPublicReview(token)
  expect(result.assets.map(a => a.id)).toEqual([asset.id])
  expect(result).not.toHaveProperty('customer')
  expect(result).not.toHaveProperty('total')
  expect(result.assets[0]).not.toHaveProperty('storagePath')
  expect(m.currentUser).not.toHaveBeenCalled()
  expect(m.findByID).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'order-b' }))
})
it.each(['approved', 'changes_requested'] as const)('updates the round and revision count through the existing transaction: %s', async decision => {
  m.currentUser.mockResolvedValue(null)
  expect(await decidePublicReview({ ...input(), decision })).toEqual({ ok: true })
  expect(round.status).toBe(decision)
  expect(order.usedRevisions).toBe(decision === 'changes_requested' ? 1 : 0)
  expect(order.jobState).toBe(decision === 'changes_requested' ? 'revision_requested' : 'accepted')
  expect(JSON.stringify(order.events)).toContain('Khách A · qua link duyệt')
  expect(JSON.stringify(order.events)).toContain('0s (25%,30%)')
  const saved = structuredClone(round)
  if (decision === 'approved') {
    const record = finalizedAcceptance(round)
    expect(record?.snapshot).toMatchObject({ schemaVersion: 2, customer: { name: 'Khách A' }, approver: { source: 'review_link' },
      approvedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/), ipHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      deliverables: [{ filename: 'Video', kind: 'preview', version: 1 }],
    })
    expect(JSON.stringify(round)).not.toContain('192.0.2.123')
    expect(JSON.stringify(round)).not.toContain(token)
    expect(await decidePublicReview({ ...input(), name: 'Tên khác khi gửi lại', decision })).toEqual({ ok: true })
    expect(round).toEqual(saved)
    await expect(getPublicReview(token)).rejects.toThrow('đã được duyệt')
    m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin', active: true })
    await revokeReviewLink({ code: 'AIS-A', roundId: 'round-a' })
    m.currentUser.mockResolvedValue(null)
    await expect(decidePublicReview({ ...input(), decision })).rejects.toThrow('thu hồi')
    expect(round.acceptanceHash).toBe(saved.acceptanceHash)
  } else {
    expect(round).not.toHaveProperty('acceptance')
    expect(round).not.toHaveProperty('acceptanceHash')
    await expect(decidePublicReview({ ...input(), decision })).rejects.toThrow()
    expect(round).toEqual(saved)
  }
  expect(m.rpc.mock.calls.filter(([fn]) => fn === 'workos_decide_review_round')).toHaveLength(1)
})
it('rejects forged/expired tokens before accessing data', async () => {
  const old = signReviewLink('order-a', 'round-a', Date.now() - 8 * 86400000).token
  for (const bad of ['bad', `x${token}`, old]) await expect(getPublicReview(bad)).rejects.toThrow()
  expect(m.findByID).not.toHaveBeenCalled()
})
it('revokes and replaces links and requires staff permissions', async () => {
  await revokeReviewLink({ code: 'AIS-A', roundId: 'round-a' })
  await expect(getPublicReview(token)).rejects.toThrow('thu hồi')
  const created = await createReviewLink({ code: 'AIS-A', roundId: 'round-a' })
  await expect(getPublicReview(token)).rejects.toThrow('thu hồi')
  expect((await getPublicReview(created.token)).assets).toHaveLength(1)
  m.currentUser.mockResolvedValue({ id: 'customer-a', collection: 'users', role: 'customer' })
  await expect(createReviewLink({ code: 'AIS-A', roundId: 'round-a' })).rejects.toThrow('quyền')
  await expect(revokeReviewLink({ code: 'AIS-A', roundId: 'round-a' })).rejects.toThrow('quyền')
})
it('denies a mismatched job, stale version, canceled order and closed round without signing media', async () => {
  const original = { ...round }
  for (const patch of [{ order: 'order-b' }, { version: 2 }, { status: 'approved' }]) {
    round = { ...original, ...patch }
    await expect(getPublicReview(token)).rejects.toThrow()
  }
  round = original; order.status = 'canceled'
  await expect(getPublicReview(token)).rejects.toThrow()
  expect(m.signedUrl).not.toHaveBeenCalled()
})
it('rejects foreign asset IDs, invalid timecodes, missing names and exhausted revisions before transaction', async () => {
  await expect(decidePublicReview({ ...input(), name: '', decision: 'approved' })).rejects.toThrow()
  await expect(decidePublicReview({ ...input(), decision: 'approved', annotations: [{ ...input().annotations[0], timeSec: 11 }] })).rejects.toThrow()
  m.findByID.mockImplementation(async ({ collection }) => collection === 'review-rounds' ? round : collection === 'orders' ? order : { ...asset, order: 'order-b' })
  await expect(decidePublicReview({ ...input(), decision: 'approved' })).rejects.toThrow('không thuộc')
  order.usedRevisions = 2
  await expect(decidePublicReview({ token, name: 'Khách', decision: 'changes_requested' })).rejects.toThrow('hết lượt')
  expect(m.rpc).not.toHaveBeenCalled()
})
it('passes the exact round snapshot so a concurrent revoke fences a pending decision', async () => {
  m.rpc.mockImplementation(async (_fn, args) => {
    expect(args.p_expected.reviewLink).toEqual(round.reviewLink)
    round = { ...round, reviewLink: null }
    return { error: { message: 'Dữ liệu vừa thay đổi.' } }
  })
  await expect(decidePublicReview({ ...input(), decision: 'approved' })).rejects.toThrow('vừa thay đổi')
  expect(order.jobState).toBe('client_review')
})
it('persists guest drawings on a paused video frame and marks on a PDF page', async () => {
  const pdf = { id: 'pdf-a', order: 'order-a', version: 1, kind: 'preview', mimeType: 'application/pdf', label: 'PDF', storagePath: 'private/pdf' }
  m.findByID.mockImplementation(async ({ collection, id }) => {
    if (collection === 'review-rounds') return structuredClone(round)
    if (collection === 'orders') return structuredClone(order)
    if (id === asset.id) return { ...asset }
    if (id === pdf.id) return { ...pdf }
    throw new Error('Missing')
  })
  m.find.mockResolvedValue({ docs: [] })
  const shape = { tool: 'arrow', color: '#2563eb', stroke: 2, points: [{ x: 10, y: 10 }, { x: 40, y: 50 }] }
  await decidePublicReview({ token, name: 'Khách A', decision: 'changes_requested', annotations: [
    { assetId: asset.id, x: 10, y: 10, timeSec: 2.5, text: 'Mũi tên', proof: { preset: 'desktop', viewportWidth: 1280, scrollY: 0, shape } },
    { assetId: pdf.id, x: 20, y: 30, page: 2, kind: 'region', region: { width: 10, height: 10 }, text: 'Trang hai' },
  ] })
  const created = m.create.mock.calls.map(c => c[0].data).filter(d => d.text?.startsWith('Khách A:'))
  expect(created[0]).toMatchObject({ kind: 'timecode', timeSec: 2.5, region: { proof: { shape } } })
  expect(created[1]).toMatchObject({ kind: 'region', page: 2, assetId: 'pdf-a', region: { width: 10, height: 10 } })
})
