import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: mocks.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => mocks }))
import { listAgentMemories, proposeAgentMemory, reviewAgentMemory } from './agentMemory'
beforeEach(() => vi.resetAllMocks())
it('denies customer access to the Studio memory catalog', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'customer', collection: 'users', role: 'customer' })
  await expect(listAgentMemories()).rejects.toThrow('chưa được cấp quyền')
  expect(mocks.find).not.toHaveBeenCalled()
})
it('lets specialists propose corrections but never self-approve them', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'specialist', collection: 'users', role: 'specialist' })
  mocks.findByID.mockResolvedValue({ id: 'agent' })
  const lesson = await proposeAgentMemory({ agent: 'agent', title: 'Correction', body: 'Use verified business facts' })
  expect(lesson.status).toBe('proposed')
  expect(lesson.createdBy).toBe('specialist')
  await expect(reviewAgentMemory({ id: lesson.id, status: 'approved' })).rejects.toThrow('chưa được cấp quyền')
  expect(mocks.update).not.toHaveBeenCalled()
})
it('inherits customer ownership from source runs instead of trusting input', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'owner', collection: 'users', role: 'admin' })
  mocks.findByID.mockImplementation(async ({ collection }) => collection === 'agent-configs' ? { id: 'agent' } : { id: 'run', agent: 'agent', status: 'completed', customer: 'shop-a', order: 'order-a' })
  const lesson = await proposeAgentMemory({ agent: 'agent', run: 'run', title: 'Brand', body: 'Always use approved names', customer: 'shop-b' })
  expect(lesson.customer).toBe('shop-a')
  expect(lesson.order).toBe('order-a')
  expect(lesson.sourceRun).toBe('run')
})
it('rejects mismatched source runs before persisting a lesson', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'owner', collection: 'users', role: 'admin' })
  mocks.findByID.mockImplementation(async ({ collection }) => collection === 'agent-configs' ? { id: 'agent' } : { id: 'run', agent: 'other', status: 'completed' })
  await expect(proposeAgentMemory({ agent: 'agent', run: 'run', title: 'Brand', body: 'Always use approved names' })).rejects.toThrow('agent này')
  expect(mocks.create).not.toHaveBeenCalled()
})