import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ signup: vi.fn(), legal: vi.fn() }))
vi.mock('./legal', () => ({ getPublicLegal: m.legal }))
vi.mock('./accountSecurity', () => ({ changeOwnPassword: vi.fn(), resetUserPassword: vi.fn(), getAccountSecurity: vi.fn(), getPasswordSupport: vi.fn() }))
vi.mock('../local-backend.server', () => ({ isLocalBackendMode: () => true, localSignInWithPassword: vi.fn(), localSignUpWithPassword: m.signup }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: {}, authStore: {} }))
import { localSignUp } from './appAuth'
beforeEach(() => { vi.resetAllMocks(); m.legal.mockResolvedValue({ legalVersion: 'v2' }) })
const input = { email: 'buyer@example.test', name: 'Buyer', password: 'Password123' }
it('rejects missing and stale consent before creating an identity', async () => {
  expect(await localSignUp(input)).toMatchObject({ ok: false })
  expect(await localSignUp({ ...input, consent: true, consentVersion: 'v1' })).toMatchObject({ ok: false })
  expect(m.signup).not.toHaveBeenCalled()
})
it('passes the current accepted version into auth metadata', async () => {
  m.signup.mockReturnValue({ ok: false, error: 'fixture stop' })
  await localSignUp({ ...input, consent: true, consentVersion: 'v2' })
  expect(m.signup).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ legalConsent: { accepted: true, version: 'v2' } }) }))
})
