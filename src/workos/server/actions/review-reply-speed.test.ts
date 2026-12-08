import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn(), client: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => { m.client(); return m } }))
import { replyManagedReview } from './review'
const key = (v: string) => [...v].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const order = { id: 'o-a', customer: 'c-a', code: 'AIS-A' }
const comment = { id: 'thread', order: order.id, replies: [] }
const staff = { id: 's1', role: 'admin', collection: 'users', active: true, permissions: ['work.manage'] }
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue(staff)
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [order] : collection === 'review-comments' ? [comment] : [staff, { id: 'c-a', active: true, name: 'Khách' }] }))
  m.update.mockResolvedValue({})
})

it('saves a staff reply with one order and one comment lookup, skipping the participant list when nobody is mentioned', async () => {
  expect(await replyManagedReview('AIS-A', key('thread'), '  Đã nhận  ')).toEqual({ ok: true })
  expect(m.find.mock.calls.map(([q]) => q.collection)).toEqual(['orders', 'review-comments'])
  expect(m.client).toHaveBeenCalledTimes(1)
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'thread', data: { replies: [expect.objectContaining({ from: 'owner', text: 'Đã nhận' })] } }))
})

it('starts the session and client lookups together and rejects empty text before any lookup', async () => {
  let release: (v: unknown) => void = () => {}
  m.currentUser.mockReturnValue(new Promise(resolve => { release = resolve }))
  const pending = replyManagedReview('AIS-A', key('thread'), 'Ok')
  await Promise.resolve(); await Promise.resolve()
  expect(m.client).toHaveBeenCalled() // the Payload client did not wait for the session
  release(staff)
  expect(await pending).toEqual({ ok: true })
  vi.clearAllMocks()
  expect(await replyManagedReview('AIS-A', key('thread'), '   ')).toEqual({ ok: false, error: 'Nội dung trả lời không hợp lệ.' })
  expect(m.currentUser).not.toHaveBeenCalled()
})

it('still validates mentions against the order participants', async () => {
  expect(await replyManagedReview('AIS-A', key('thread'), '@Khách', ['c-a'])).toEqual({ ok: true })
  expect(m.find.mock.calls.map(([q]) => q.collection)).toContain('users')
  expect(await replyManagedReview('AIS-A', key('thread'), '@Lạ', ['stranger'])).toEqual({ ok: false, error: expect.stringContaining('không thuộc') })
})
