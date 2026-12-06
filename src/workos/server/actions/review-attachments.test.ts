import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), signedUrl: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { uploadReviewReplyMedia, getReviewReplyMediaUrl } from './review'
const key = (v: string) => [...v].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const order = { id: 'o-a', customer: 'c-a', code: 'AIS-A' }
const media = { id: 'media', order: order.id, storagePath: 'private/media', alt: 'proof.pdf', mimeType: 'application/pdf', filesize: 3 }
const comment = { id: 'thread', order: order.id, replies: [{ attachment: { id: media.id, name: media.alt, mimeType: media.mimeType } }] }
const file = { name: 'proof.pdf', mimetype: 'application/pdf', size: 3, data: new Uint8Array([1, 2, 3]) }
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'c-a', role: 'customer', collection: 'users', active: true })
  m.find.mockImplementation(async ({ collection, user }) => ({ docs: user?.id === 'c-a' ? collection === 'orders' ? [order] : collection === 'review-comments' ? [comment] : [] : [] }))
  m.findByID.mockResolvedValue(media)
  m.create.mockResolvedValue(media)
  m.signedUrl.mockResolvedValue('/signed')
})
it('uploads for an order member and signs only an attachment linked to its reply', async () => {
  expect(await uploadReviewReplyMedia('AIS-A', file)).toEqual({ id: 'media', name: 'proof.pdf', mimeType: 'application/pdf', size: 3 })
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ customer: 'c-a', order: 'o-a' }) }))
  expect(await getReviewReplyMediaUrl('AIS-A', key('thread'), 'media')).toEqual({ url: '/signed', size: 3 })
  await expect(getReviewReplyMediaUrl('AIS-A', key('thread'), 'unlinked')).rejects.toThrow('không thuộc')
})
it('denies upload and signed URLs to another customer before reading media', async () => {
  m.currentUser.mockResolvedValue({ id: 'c-b', role: 'customer', collection: 'users', active: true })
  await expect(uploadReviewReplyMedia('AIS-A', file)).rejects.toThrow()
  await expect(getReviewReplyMediaUrl('AIS-A', key('thread'), 'media')).rejects.toThrow()
  expect(m.create).not.toHaveBeenCalled(); expect(m.signedUrl).not.toHaveBeenCalled(); expect(m.findByID).not.toHaveBeenCalled()
})
it('defends upload ownership even if an adapter returns a foreign order and denies foreign media', async () => {
  m.find.mockResolvedValue({ docs: [{ ...order, customer: 'c-b' }] })
  await expect(uploadReviewReplyMedia('AIS-A', file)).rejects.toThrow()
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [order] : [comment] }))
  m.findByID.mockResolvedValue({ ...media, order: 'foreign' })
  await expect(getReviewReplyMediaUrl('AIS-A', key('thread'), 'media')).rejects.toThrow('không thuộc')
  expect(m.signedUrl).not.toHaveBeenCalled()
})
it('rejects invalid upload lengths before storage', async () => {
  await expect(uploadReviewReplyMedia('AIS-A', { ...file, size: 4 })).rejects.toThrow()
  expect(m.create).not.toHaveBeenCalled()
})
