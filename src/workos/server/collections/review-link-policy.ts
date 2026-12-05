import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export type ReviewLinkClaims = { order: string; round: string; nonce: string; expires: number }
export type ReviewLinkState = { nonce: string; expires: number; revoked?: boolean }
const lifetime = 7 * 24 * 3600_000
function secret() {
  const key = process.env.REVIEW_LINK_SECRET || process.env.RUNTIME_CREDENTIAL_ENCRYPTION_KEY
  if (!key || key.length < 32) throw new Error('Chưa cấu hình khóa ký link duyệt (tối thiểu 32 ký tự).')
  return key
}
export function signReviewLink(order: string, round: string, now = Date.now()) {
  const claims: ReviewLinkClaims = { order, round, nonce: randomBytes(24).toString('base64url'), expires: now + lifetime }
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  const signature = createHmac('sha256', secret()).update(`review-link:v1:${body}`).digest('base64url')
  return { token: `${body}.${signature}`, claims }
}
export function verifyReviewLink(token: string, now = Date.now()): ReviewLinkClaims {
  if (typeof token !== 'string' || token.length > 2048) throw new Error('Link duyệt không hợp lệ.')
  const parts = token.split('.')
  if (parts.length !== 2) throw new Error('Link duyệt không hợp lệ.')
  const expected = createHmac('sha256', secret()).update(`review-link:v1:${parts[0]}`).digest('base64url')
  if (parts[1].length !== expected.length || !timingSafeEqual(Buffer.from(parts[1]), Buffer.from(expected))) throw new Error('Link duyệt không hợp lệ.')
  let claims: ReviewLinkClaims
  try { claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) } catch { throw new Error('Link duyệt không hợp lệ.') }
  if (!claims || typeof claims.order !== 'string' || !claims.order || typeof claims.round !== 'string' || !claims.round || typeof claims.nonce !== 'string' || !Number.isFinite(claims.expires)) throw new Error('Link duyệt không hợp lệ.')
  if (claims.expires <= now) throw new Error('Link duyệt đã hết hạn. Vui lòng xin link mới.')
  return claims
}
export function assertReviewLinkState(claims: ReviewLinkClaims, state: ReviewLinkState | undefined) {
  if (!state || state.revoked || state.nonce !== claims.nonce || state.expires !== claims.expires) throw new Error('Link duyệt đã bị thu hồi hoặc thay thế.')
}
