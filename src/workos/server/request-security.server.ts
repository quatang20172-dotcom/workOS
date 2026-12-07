import { createHash } from 'node:crypto'

export const RATE_MESSAGE = 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.'
type Bucket = { tokens: number; at: number }
export class TokenBuckets {
  private buckets = new Map<string, Bucket>()
  constructor(private capacity = 20, private refillPerSecond = 0.2, private maxKeys = 10000) {}
  take(key: string, now = Date.now()) {
    let bucket = this.buckets.get(key)
    if (!bucket) {
      // Bound memory without evicting active limits under a key-flood.
      for (const [id, value] of this.buckets) {
        if (now - value.at >= this.capacity / this.refillPerSecond * 1000) this.buckets.delete(id)
      }
      if (this.buckets.size >= this.maxKeys) return { allowed: false, retryAfter: 60 }
      bucket = { tokens: this.capacity, at: now }
      this.buckets.set(key, bucket)
    }
    bucket.tokens = Math.min(this.capacity, bucket.tokens + Math.max(0, now - bucket.at) / 1000 * this.refillPerSecond)
    bucket.at = Math.max(bucket.at, now)
    if (bucket.tokens < 1) return { allowed: false, retryAfter: Math.max(1, Math.ceil((1 - bucket.tokens) / this.refillPerSecond)) }
    bucket.tokens--
    return { allowed: true, retryAfter: 0 }
  }
}
const limits = new TokenBuckets()
export function requestIdentity(request: Request) {
  // Enable only behind a proxy that overwrites X-Forwarded-For and blocks direct origin access.
  const ip = process.env.TRUST_PROXY === 'true' ? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 128) : ''
  return createHash('sha256').update(ip || 'untrusted-origin').digest('hex')
}
export function rpcRateRoute(module: string, fn: string) {
  if (module === 'appAuth') return 'rpc:auth'
  if (module === 'reviewLinks' && ['getPublicReview', 'decidePublicReview', 'updatePublicReviewThread', 'uploadPublicReviewReplyMedia', 'getPublicReviewReplyMediaUrl'].includes(fn)) return 'rpc:public-review'
  if (module === 'proofCapture' && ['captureProofPage', 'uploadProofPageCapture'].includes(fn)) return 'rpc:proof-capture'
  if (module === 'reviewRounds' && fn === 'verifyOrderAcceptance') return 'rpc:public-acceptance'
  if (module === 'legal') return 'rpc:public-legal'
  if (module === 'growth' && fn === 'applyMyQuoteCode') return 'rpc:growth-code'
  return null
}
export function takeRequest(request: Request, route: string) {
  return limits.take(`${requestIdentity(request)}:${route}`)
}
export function secureResponse(response: Response, requestId: string) {
  const headers = new Headers(response.headers)
  headers.set('X-Request-Id', requestId)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'none'")
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
