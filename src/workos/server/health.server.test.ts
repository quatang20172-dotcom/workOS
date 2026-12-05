import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ local: vi.fn(), query: vi.fn() }))
vi.mock('./local-backend.server', () => ({ isLocalBackendMode: m.local, getBackendAdmin: async () => ({ from: () => ({ select: () => ({ limit: m.query }) }) }) }))
import { checkHealth } from './health.server'
beforeEach(() => { vi.resetAllMocks(); m.local.mockReturnValue(false); vi.stubEnv('AGENTRUN_API_KEY', 'fixture-secret'); vi.stubEnv('AGENTRUN_AGENT_ID', 'fixture-id') })
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })
it('checks storage reachability and only exposes configuration booleans', async () => {
  m.query.mockResolvedValue({ error: null, data: [{ slug: 'private-slug' }] })
  const result = await checkHealth()
  expect(result).toMatchObject({ ok: true, dependencies: { supabase: 'reachable', agentRunConfigured: true } })
  expect(JSON.stringify(result)).not.toMatch(/fixture|private-slug/)
})
it('fails closed for dependency failure and missing production Supabase', async () => {
  m.query.mockResolvedValue({ error: { message: 'secret upstream error' } })
  expect(await checkHealth()).toMatchObject({ ok: false, dependencies: { supabase: 'unreachable' } })
  m.local.mockReturnValue(true)
  vi.stubEnv('AGENTRUN_API_KEY', '')
  expect(await checkHealth()).toMatchObject({ ok: false, dependencies: { supabase: 'not-configured', agentRunConfigured: false } })
})
it('returns after a bounded wait without returning upstream exceptions', async () => {
  vi.useFakeTimers()
  m.query.mockReturnValue(new Promise(() => {}))
  const result = checkHealth()
  await vi.advanceTimersByTimeAsync(3001)
  expect(await result).toMatchObject({ ok: false, dependencies: { supabase: 'unreachable' } })
})
