import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), create: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { exportOwnData, requestAccountDeletion } from './dataRequests'
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'a', collection: 'users', role: 'customer', name: 'Buyer', email: 'a@example.test', active: true, password: 'never-export' })
  m.find.mockImplementation(async ({ collection }) => ({ docs: ['orders', 'quotes', 'credit-transactions', 'brand-kits'].includes(collection) ? [{ id: 'own', customer: 'a', code: 'OWN' }, { id: 'other', customer: 'b', code: 'OTHER' }] : [] }))
  m.create.mockResolvedValue({ id: 'request' })
})
it('exports only the authenticated customer records using explicit projections', async () => {
  const data = await exportOwnData()
  expect(data.orders).toEqual([{ id: 'own', code: 'OWN' }])
  expect(JSON.stringify(data)).not.toMatch(/OTHER|never-export/)
  expect(data.profile).toHaveProperty('email', 'a@example.test')
})
it('creates an open admin data request without hard deletion and deduplicates retries', async () => {
  expect(await requestAccountDeletion({ confirmation: 'XÓA' })).toEqual({ id: 'request' })
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ collection: 'data-requests', data: { customer: 'a', kind: 'delete', status: 'open' } }))
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'data-requests' ? [{ id: 'existing' }] : [] }))
  expect(await requestAccountDeletion({ confirmation: 'XÓA' })).toEqual({ id: 'existing' })
  expect(m.create).toHaveBeenCalledTimes(1)
})
it('rejects anonymous export and missing deletion confirmation', async () => {
  await expect(requestAccountDeletion({ confirmation: '' })).rejects.toThrow('xác nhận')
  m.currentUser.mockResolvedValue(null)
  await expect(exportOwnData()).rejects.toThrow('đăng nhập')
  expect(m.create).not.toHaveBeenCalled()
})
