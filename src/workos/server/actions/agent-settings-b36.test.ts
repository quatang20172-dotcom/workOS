import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findGlobal: vi.fn(), writeSettings: vi.fn(), create: vi.fn(), update: vi.fn(), compare: vi.fn() }))
vi.mock('../collections/settings-cas.server', () => ({ readStudioSettingsRaw: m.findGlobal, writeStudioSettings: m.writeSettings }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../document-safety.server', () => ({ compareDocument: m.compare, claimPublicChat: vi.fn() }))
import { setDefaultAgent, saveAgentConfig } from './modules'
let agents: Record<string, unknown>[]
beforeEach(() => {
  vi.clearAllMocks()
  agents = [{ id: 'a', name: 'Mai', runtime: 'r', enabled: true, instructions: 'Write', role: 'Writer', createdAt: '2026-12-01' }]
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', active: true, role: 'admin' })
  m.findGlobal.mockResolvedValue({ agentDefaults: { '*:quality': 'q' } })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'agent-configs' ? agents : collection === 'runtime-configs' ? [{ id: 'r', kind: 'lovable' }] : collection === 'services' ? [{ id: 'post', code: 'post' }] : [] }))
})
it('sets a stage default while preserving other scopes and audits the actor', async () => {
  await setDefaultAgent({ agent: 'a', service: 'post', stage: 'production' })
  expect(m.writeSettings).toHaveBeenCalledWith([expect.objectContaining({ section: 'agentDefaults', scope: 'post:production', expected: { 'post:production': null }, patch: { 'post:production': 'a' }, audit: expect.objectContaining({ actor: 'admin' }) })])
})
it('rejects disabled agents, unknown services and unauthorized actors', async () => {
  agents[0].enabled = false
  await expect(setDefaultAgent({ agent: 'a', service: 'post', stage: 'production' })).rejects.toThrow('đang bật')
  agents[0].enabled = true
  await expect(setDefaultAgent({ agent: 'a', service: 'unknown', stage: 'quality' })).rejects.toThrow('không tồn tại')
  m.currentUser.mockResolvedValue({ id: 'c', role: 'customer', active: true })
  await expect(setDefaultAgent({ agent: 'a', service: 'post', stage: 'quality' })).rejects.toThrow('chưa được cấp quyền')
  expect(m.writeSettings).not.toHaveBeenCalled()
})
it('preserves new agent fields and creates a disabled copy without mutating the source', async () => {
  const copy = await saveAgentConfig({ name: 'Mai (bản sao)', runtime: 'r', instructions: 'Write {brief}', model: 'model-a', description: 'Assistant', monthlyBudgetUsd: 4, runBudgetUsd: 1, enabled: false })
  expect(copy.id).not.toBe('a')
  expect(copy).toMatchObject({ enabled: false, model: 'model-a', monthlyBudgetUsd: 4, runBudgetUsd: 1 })
  expect(agents[0].enabled).toBe(true)
  expect(m.compare).not.toHaveBeenCalled()
})
