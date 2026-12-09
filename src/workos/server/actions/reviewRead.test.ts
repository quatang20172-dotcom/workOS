import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn(), from: vi.fn(), select: vi.fn(), signedUrl: vi.fn(), local: false }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => m, isLocalBackendMode: () => m.local }))
import { markReviewThreadRead } from './reviewRead'
import { getPublicReview, markPublicReviewThreadRead } from './reviewLinks'
import { signReviewLink } from '../collections/review-link-policy'
const key = (v: string) => [...v].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
type Comment = { id: string; order: string; round: string; version: number; text: string; replies: { text: string; from: string; sentAt: string }[]; region: { proof: { label: string }; metadata: { reads: Record<string, number> } } }
let comment: Comment, link: ReturnType<typeof signReviewLink>, round: Record<string, unknown>, writes: Record<string, unknown>[]
beforeEach(() => {
  vi.resetAllMocks(); m.local = false
  vi.stubEnv('REVIEW_LINK_SECRET', 'test-review-link-secret-with-at-least-32-characters')
  link = signReviewLink('o', 'r')
  round = { id: 'r', order: 'o', stage: 'client', version: 1, status: 'pending', reviewLink: { nonce: link.claims.nonce, expires: link.claims.expires } }
  const order = { id: 'o', code: 'AIS-1', customer: 'c', version: 1, jobState: 'client_review', status: 'active' }
  comment = { id: 'thread', order: 'o', round: 'r', version: 1, text: 'Note', replies: [{ text: 'One', from: 'owner', sentAt: '2026-12-06' }, { text: 'Two', from: 'owner', sentAt: '2026-12-06' }], region: { proof: { label: 'Keep geometry' }, metadata: { reads: { another: 1 } } } }
  writes = []
  m.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer', active: true })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [order] : collection === 'review-rounds' ? [round] : collection === 'review-comments' ? [structuredClone(comment)] : [] }))
  m.findByID.mockImplementation(async ({ collection }) => collection === 'review-rounds' ? round : collection === 'orders' ? order : structuredClone(comment))
  m.from.mockImplementation(() => { const q = { update: (v: Record<string, unknown>) => { writes.push(v); return q }, eq: () => q, select: m.select }; return q })
  m.select.mockImplementation(async () => { comment = { ...comment, ...(writes.at(-1)!.data as object) }; return { data: [{ id: comment.id }] } })
})
afterEach(() => vi.unstubAllEnvs())
it('retries a read CAS conflict, preserving concurrent readers and clamping to displayed replies', async () => {
  m.select.mockImplementationOnce(async () => { comment.region.metadata.reads.concurrent = 2; comment.replies.push({ text: 'New', from: 'owner', sentAt: '2026-12-06' }); return { data: [] } })
  await expect(markReviewThreadRead('AIS-1', key('thread'), 2)).resolves.toEqual({ ok: true })
  expect(writes).toHaveLength(2)
  expect(comment.region.metadata.reads).toEqual({ another: 1, concurrent: 2, c: 2 })
  expect(comment.replies).toHaveLength(3)
  expect(comment.region.proof.label).toBe('Keep geometry')
})
it('stores guest read counts by link ID and returns the same unread count after reload', async () => {
  expect((await getPublicReview(link.token)).threads[0].unread).toBe(2)
  await markPublicReviewThreadRead(link.token, key('thread'), 1)
  expect(comment.region.metadata.reads[`link:${link.claims.nonce}`]).toBe(1)
  expect(JSON.stringify(writes)).not.toContain(link.token)
  expect((await getPublicReview(link.token)).threads[0].unread).toBe(1)
  await markPublicReviewThreadRead(link.token, key('thread'), 0)
  expect((await getPublicReview(link.token)).threads[0].unread).toBe(1)
  round.reviewLink = null
  await expect(markPublicReviewThreadRead(link.token, key('thread'), 2)).rejects.toThrow()
})
it('revalidates guest capabilities after a CAS conflict and rejects exhausted retries', async () => {
  m.select.mockImplementationOnce(async () => { round.reviewLink = null; return { data: [] } })
  await expect(markPublicReviewThreadRead(link.token, key('thread'), 2)).rejects.toThrow()
  expect(writes).toHaveLength(1)
  m.select.mockResolvedValue({ data: [] })
  await expect(markReviewThreadRead('AIS-1', key('thread'), 2)).rejects.toThrow('vừa thay đổi')
  expect(writes).toHaveLength(4)
})
it('rejects missing/foreign comments, invalid positions and inactive users without writing', async () => {
  await expect(markReviewThreadRead('AIS-foreign', key('thread'), 1)).rejects.toThrow()
  await expect(markReviewThreadRead('AIS-1', key('thread'), -1)).rejects.toThrow()
  comment.order = 'foreign'
  await expect(markPublicReviewThreadRead(link.token, key('thread'), 1)).rejects.toThrow()
  m.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer', active: false })
  await expect(markReviewThreadRead('AIS-1', key('thread'), 1)).rejects.toThrow()
  expect(m.from).not.toHaveBeenCalled()
})
it('retries a changed local snapshot before merging its read metadata', async () => {
  m.local = true
  m.findByID.mockImplementationOnce(async () => { comment.region.metadata.reads.local = 1; return structuredClone(comment) })
  await markReviewThreadRead('AIS-1', key('thread'), 2)
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ data: { region: expect.objectContaining({ metadata: { reads: { another: 1, local: 1, c: 2 } } }) } }))
})

it('lets a customer mark a client-round thread read although review rounds deny collection reads', async () => {
  // Mirror the ReviewRounds access rule (read: () => false): an untrusted lookup is refused.
  const base = m.find.getMockImplementation()!
  m.find.mockImplementation(async (args: { collection: string; overrideAccess?: boolean; where?: unknown }) => {
    if (args.collection === 'review-rounds' && !args.overrideAccess) throw new Error('Bạn không có quyền thực hiện thao tác này.')
    return base(args)
  })
  await expect(markReviewThreadRead('AIS-1', key('thread'), 2)).resolves.toEqual({ ok: true })
  expect(m.find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'review-rounds', overrideAccess: true, where: expect.objectContaining({ order: { in: ['o'] } }) }))
  // an internal QC thread stays invisible to the customer
  round.stage = 'internal_qc'
  await expect(markReviewThreadRead('AIS-1', key('thread'), 2)).rejects.toThrow('Không tìm thấy')
})
