import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  currentUser: vi.fn(),
  findByID: vi.fn(),
  update: vi.fn(),
}))

vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))

import { updateManagedCustomer } from './staff'

beforeEach(() => {
  vi.clearAllMocks()
})

it('denies customer role or unprivileged users from updating customer notes and tags', async () => {
  m.currentUser.mockResolvedValue({ id: 'c1', role: 'customer', collection: 'users' })
  const res = await updateManagedCustomer('c1', { tags: ['VIP'], note: 'Note' })
  expect(res.ok).toBe(false)
  if (!res.ok) expect(res.error).toContain('không có quyền')
})

it('allows admin or permitted staff to update customer tags and note', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin1', role: 'admin', collection: 'users', active: true })
  m.findByID.mockResolvedValue({ id: 'c1', role: 'customer', tags: ['Cu'], note: 'Old note' })
  m.update.mockResolvedValue({ id: 'c1', tags: ['VIP', 'Moi'], note: 'Khach quen can chu y' })

  const res = await updateManagedCustomer('c1', { tags: ['VIP', 'Moi'], note: 'Khach quen can chu y' })
  expect(res.ok).toBe(true)
  if (res.ok) {
    expect(res.customer.tags).toEqual(['VIP', 'Moi'])
    expect(res.customer.note).toBe('Khach quen can chu y')
  }
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({
    collection: 'users',
    id: 'c1',
    data: { tags: ['VIP', 'Moi'], note: 'Khach quen can chu y' },
  }))
})
