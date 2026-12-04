import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { listReviewRounds } from './reviewRounds'

beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'c1', collection: 'users', role: 'customer', active: true })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => {
    if (collection === 'orders') return { docs: [{ id: 'o1', customer: 'c1' }] }
    return { docs: [] }
  })
})

it('returns no rounds for legacy orders without creating any data', async () => {
  expect(await listReviewRounds('AIS-1')).toEqual([])
  expect(m.find).toHaveBeenLastCalledWith(expect.objectContaining({
    collection: 'review-rounds', overrideAccess: true,
    where: { and: [{ order: { equals: 'o1' } }, { stage: { equals: 'client' } }] },
  }))
})
it('denies anonymous and inactive callers before reading orders', async () => {
  for (const user of [null, { id: 'c1', collection: 'users', role: 'customer', active: false }]) {
    m.currentUser.mockResolvedValue(user)
    await expect(listReviewRounds('AIS-1')).rejects.toThrow('đăng nhập')
  }
  expect(m.find).not.toHaveBeenCalled()
})
it('denies another customer even if the payload mock returns an unscoped order', async () => {
  m.currentUser.mockResolvedValue({ id: 'c2', collection: 'users', role: 'customer' })
  await expect(listReviewRounds('AIS-1')).rejects.toThrow('Không tìm thấy')
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'review-rounds' }))
})
it('denies partner or shop identities with customer profiles', async () => {
  m.find.mockResolvedValue({ docs: [{ id: 'membership' }] })
  await expect(listReviewRounds('AIS-1')).rejects.toThrow('tài khoản khách hàng')
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'orders' }))
})
it('allows approval staff to read both stages with overdue derived on read', async () => {
  m.currentUser.mockResolvedValue({ id: 's1', collection: 'users', role: 'specialist', permissions: ['approvals.manage'] })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({
    docs: collection === 'orders' ? [{ id: 'o1', customer: 'c1' }] : [{
      id: 'r1', order: 'o1', version: 1, stage: 'internal_qc', status: 'pending',
      dueAt: '2000-01-01T00:00:00Z', privateData: 'hidden',
    }],
  }))
  const result = await listReviewRounds('AIS-1')
  expect(result[0]).toMatchObject({ id: 'r1', overdue: true, stage: 'internal_qc' })
  expect(result[0]).not.toHaveProperty('privateData')
  expect(m.find).toHaveBeenLastCalledWith(expect.objectContaining({ where: { order: { equals: 'o1' } } }))
})
