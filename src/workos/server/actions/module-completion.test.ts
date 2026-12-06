import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn(), findGlobal: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: mocks.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => mocks }))
import { saveManagedStaff } from './staff'
import { getOrderAssetUrl } from './delivery'
import { trackResourceDownload } from './resources'
import { moduleAI } from '../ai/module-ai.server'
beforeEach(() => { vi.clearAllMocks() })
it('does not permit a delegated personnel manager to grant admin', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'm', collection: 'users', role: 'manager', permissions: ['team.manage'] })
  const result = await saveManagedStaff({ name: 'Admin', email: 'admin@example.test', role: 'admin', active: true, skills: [], maxQueue: 8 })
  expect(result.ok).toBe(false)
  expect(mocks.create).not.toHaveBeenCalled()
})
it('denies original file URL for an unpaid customer order', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer' })
  mocks.find.mockResolvedValue({ docs: [{ id: 'o', customer: 'c', status: 'awaiting_final', paid: 50000, total: 100000 }] })
  mocks.findByID.mockResolvedValue({ id: 'a', order: 'o', kind: 'original', storagePath: 'private/file' })
  await expect(getOrderAssetUrl({ code: 'ORDER', asset: 'a' })).rejects.toThrow('Tệp chưa được mở')
})
it('does not issue download access to an unfulfilled resource purchase', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer' })
  mocks.findByID.mockResolvedValue({ status: 'pending' })
  expect(await trackResourceDownload('purchase')).toEqual({ ok: false })
  expect(mocks.update).not.toHaveBeenCalled()
})
it('enforces the Studio AI-off setting before calling a provider', async () => {
  mocks.findGlobal.mockResolvedValue({ aiEnabled: false })
  await expect(moduleAI({ instructions: 'test', prompt: 'test' }, { source: 'other' })).rejects.toThrow('AI đang tắt')
  expect(mocks.find).not.toHaveBeenCalled()
})
it('hides a future draft even while the current version is approved', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer' })
  mocks.find.mockResolvedValue({ docs: [{ id: 'o', customer: 'c', jobState: 'client_review', version: 1 }] })
  mocks.findByID.mockResolvedValue({ order: 'o', kind: 'preview', version: 2, storagePath: 'future/draft' })
  await expect(getOrderAssetUrl({ code: 'ORDER', asset: 'a' })).rejects.toThrow('Tệp chưa được mở')
})