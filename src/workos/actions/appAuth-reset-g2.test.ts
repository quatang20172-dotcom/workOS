import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ reset: vi.fn(), rpc: vi.fn() }))
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { resetPasswordForEmail: m.reset } } }))
vi.mock('../rpc.functions', () => ({ rpc: m.rpc, setClientLocalToken: vi.fn() }))
import { requestPasswordReset } from './appAuth'
beforeEach(() => {
  vi.clearAllMocks(); m.rpc.mockResolvedValue(undefined); m.reset.mockResolvedValue({ error: null })
  vi.stubGlobal('window', { location: { origin: 'https://studio.example' } })
})
afterEach(() => vi.unstubAllGlobals())
it('uses the recovery hash route and returns the same result for unknown accounts', async () => {
  expect(await requestPasswordReset(' OWNER@Example.com ')).toEqual({ ok: true })
  expect(m.reset).toHaveBeenCalledWith('owner@example.com', { redirectTo: 'https://studio.example/?reset=1#/dat-lai-mat-khau' })
  m.reset.mockResolvedValue({ error: { code: 'user_not_found', status: 400, message: 'User not found' } })
  expect(await requestPasswordReset('missing@example.com')).toEqual({ ok: true })
})
it('rejects invalid input locally and preserves rate limit feedback', async () => {
  expect(await requestPasswordReset('bad')).toEqual({ ok: false, error: 'Email chưa đúng định dạng.' })
  expect(m.reset).not.toHaveBeenCalled()
  m.reset.mockResolvedValue({ error: { status: 429, message: 'Too many requests' } })
  expect(await requestPasswordReset('owner@example.com')).toMatchObject({ ok: false, error: expect.stringContaining('quá nhiều lần') })
})
