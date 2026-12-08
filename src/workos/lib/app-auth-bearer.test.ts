import { expect, it, vi } from 'vitest'
vi.mock('@/workos/server/local-backend.server', () => ({ getBackendAdmin: vi.fn() }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: vi.fn() }))
import { AUTH_UNAVAILABLE_MESSAGE, resolveBearer } from './app-auth'

const db = (impl: () => Promise<unknown>) => ({ auth: { getUser: vi.fn(impl) } }) as never

it('resolves a valid token and treats a rejected one as anonymous', async () => {
  expect(await resolveBearer(db(async () => ({ data: { user: { id: 'u1', email: 'A@Example.com', user_metadata: { name: 'A' } } }, error: null })), 't')).toEqual({ authUserId: 'u1', email: 'a@example.com', metadata: { name: 'A' } })
  expect(await resolveBearer(db(async () => ({ data: { user: null }, error: { status: 403 } })), 't')).toEqual({ authUserId: null, email: null, metadata: {} })
  expect(await resolveBearer(db(async () => ({ data: { user: null }, error: { message: 'Invalid token' } })), 't')).toEqual({ authUserId: null, email: null, metadata: {} })
  expect(await resolveBearer(db(async () => { throw new Error('unused') }), '')).toEqual({ authUserId: null, email: null, metadata: {} })
})

it('a restarting or unreachable auth service is an error, never a silent sign-out', async () => {
  await expect(resolveBearer(db(async () => ({ data: { user: null }, error: { status: 503 } })), 't')).rejects.toThrow(AUTH_UNAVAILABLE_MESSAGE)
  await expect(resolveBearer(db(async () => ({ data: { user: null }, error: { status: 0 } })), 't')).rejects.toThrow(AUTH_UNAVAILABLE_MESSAGE)
  await expect(resolveBearer(db(async () => ({ data: { user: null }, error: { name: 'AuthRetryableFetchError' } })), 't')).rejects.toThrow(AUTH_UNAVAILABLE_MESSAGE)
  await expect(resolveBearer(db(async () => { throw new TypeError('fetch failed') }), 't')).rejects.toThrow(AUTH_UNAVAILABLE_MESSAGE)
})
