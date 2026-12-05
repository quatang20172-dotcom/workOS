import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { assertReviewLinkState, signReviewLink, verifyReviewLink } from './review-link-policy'

beforeEach(() => vi.stubEnv('REVIEW_LINK_SECRET', 'test-review-link-secret-with-at-least-32-characters'))
afterEach(() => vi.unstubAllEnvs())
it('signs scoped random tokens with a seven day lifetime', () => {
  const { token, claims } = signReviewLink('order-a', 'round-a', 1000)
  expect(verifyReviewLink(token, 1001)).toEqual(claims)
  expect(claims).toMatchObject({ order: 'order-a', round: 'round-a', expires: 1000 + 7 * 86400000 })
  expect(signReviewLink('order-a', 'round-a', 1000).token).not.toBe(token)
})
it('rejects tampering, malformed input, expiration at the boundary and changed secrets', () => {
  const { token, claims } = signReviewLink('a', 'r', 1000)
  for (const bad of ['', 'bad', `${token}.extra`, `x${token}`, token.slice(0, -1)]) expect(() => verifyReviewLink(bad, 1001)).toThrow()
  expect(() => verifyReviewLink(token, claims.expires)).toThrow('hết hạn')
  expect(verifyReviewLink(token, claims.expires - 1)).toEqual(claims)
  vi.stubEnv('REVIEW_LINK_SECRET', 'another-review-secret-with-at-least-32-characters')
  expect(() => verifyReviewLink(token, 1001)).toThrow('không hợp lệ')
})
it('fails closed without a configured secret and supports the runtime key fallback', () => {
  vi.stubEnv('REVIEW_LINK_SECRET', '')
  vi.stubEnv('RUNTIME_CREDENTIAL_ENCRYPTION_KEY', '')
  expect(() => signReviewLink('a', 'r')).toThrow('khóa ký')
  vi.stubEnv('RUNTIME_CREDENTIAL_ENCRYPTION_KEY', 'runtime-test-key-with-at-least-32-characters')
  const { token, claims } = signReviewLink('a', 'r')
  expect(verifyReviewLink(token)).toEqual(claims)
})
it('rejects revoked, replaced and missing persisted link state', () => {
  const { claims } = signReviewLink('a', 'r')
  const state = { nonce: claims.nonce, expires: claims.expires }
  expect(() => assertReviewLinkState(claims, state)).not.toThrow()
  for (const invalid of [undefined, { ...state, revoked: true }, { ...state, nonce: 'other' }, { ...state, expires: 1 }]) expect(() => assertReviewLinkState(claims, invalid)).toThrow('thu hồi')
})
