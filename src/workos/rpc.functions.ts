import { createServerFn } from '@tanstack/react-start'
import { getRequest, setResponseStatus, setResponseHeader } from '@tanstack/react-start/server'

type RpcInput = { module: string; fn: string; args: unknown[]; localToken?: string }

let memoryLocalToken: string | null = null

export function setClientLocalToken(token: string | null) {
  memoryLocalToken = token
  if (typeof window !== 'undefined') {
    try {
      if (token) window.sessionStorage?.setItem('workos_local_token', token)
      else window.sessionStorage?.removeItem('workos_local_token')
    } catch {
      // ignore storage restrictions
    }
  }
}

export function getClientLocalToken(): string | null {
  if (memoryLocalToken) return memoryLocalToken
  if (typeof window !== 'undefined') {
    try {
      return window.sessionStorage?.getItem('workos_local_token') ?? null
    } catch {
      return null
    }
  }
  return null
}

export const workosRpc = createServerFn({ method: 'POST' })
  .inputValidator((async (input: RpcInput | FormData): Promise<RpcInput> => {
    if (input instanceof FormData) {
      const file = input.get('file')
      if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error('Bạn chọn tệp tối đa 5 MB.')
      const publicToken = input.get('reviewToken')
      return {
        module: publicToken ? 'reviewLinks' : 'review',
        fn: publicToken ? 'uploadPublicReviewReplyMedia' : 'uploadReviewReplyMedia',
        args: [String(publicToken || input.get('code') || ''), { name: file.name, mimetype: file.type, size: file.size, data: new Uint8Array(await file.arrayBuffer()) }],
        localToken: String(input.get('localToken') || ''),
      }
    }
    if (!input || typeof input.module !== 'string' || typeof input.fn !== 'string' || !Array.isArray(input.args)) throw new Error('Invalid request')
    return input
  }) as unknown as (input: RpcInput) => Promise<RpcInput>)
  .handler(async ({ data }) => {
    const request = getRequest()
    if (data.module === 'reviewRounds' && ['listOrderAcceptances', 'getOrderAcceptance', 'verifyOrderAcceptance'].includes(data.fn)) setResponseHeader('Cache-Control', 'no-store')
    const { rpcRateRoute, takeRequest, RATE_MESSAGE } = await import('./server/request-security.server')
    const route = rpcRateRoute(data.module, data.fn)
    if (route) {
      const limit = takeRequest(request, route)
      if (!limit.allowed) {
        setResponseStatus(429)
        setResponseHeader('Retry-After', String(limit.retryAfter))
        return { ok: false as const, error: RATE_MESSAGE }
      }
    }
    const [{ registry }, { authStore }, { getBackendAdmin }] = await Promise.all([
      import('./server/registry'),
      import('./lib/app-auth'),
      import('./server/local-backend.server'),
    ])
    const mod = registry[data.module]
    const fn = mod && Object.prototype.hasOwnProperty.call(mod, data.fn) ? mod[data.fn] : undefined
    if (typeof fn !== 'function') throw new Error(`Unknown action: ${data.module}.${data.fn}`)

    const reqHeaders = getRequest().headers
    const localToken = data.localToken || reqHeaders.get('x-workos-local-token') || ''
    const header = reqHeaders.get('authorization') ?? ''
    const token = localToken || (header.startsWith('Bearer ') ? header.slice(7) : '')
    let ctx = { authUserId: null as string | null, email: null as string | null, metadata: {} as Record<string, unknown> }
    if (token) {
      const supabaseAdmin = await getBackendAdmin()
      const { data: auth } = await supabaseAdmin.auth.getUser(token)
      if (auth.user?.email) ctx = { authUserId: auth.user.id, email: auth.user.email.toLowerCase(), metadata: auth.user.user_metadata ?? {} }
    }
    try {
      const result = await authStore.run(ctx, () => (fn as (...a: unknown[]) => Promise<unknown>)(...data.args))
      return { ok: true as const, json: JSON.stringify(result ?? null) }
    } catch (error) {
      const { logRequestError } = await import('@/lib/request-context.server')
      logRequestError('rpc_error')
      if (data.module === 'modules' && (data.fn === 'runAgent' || data.fn === 'publicSalesChat')) {
        const { APIError } = await import('./server/payload-lite')
        if (error instanceof APIError && error.status === 429) setResponseStatus(429)
      }
      return { ok: false as const, error: error instanceof Error && /[À-ỹ]/u.test(error.message) && !/https?:|token|api.?key|secret|password|authorization|bearer/i.test(error.message) ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại hoặc liên hệ Studio.' }
    }
  })

/** Reads that hang (cold start, stalled connection) must end so screens can show an error with "Thử lại" instead of loading forever. */
export const READ_RPC_TIMEOUT_MS = 25_000
export const RPC_TIMEOUT_MESSAGE = 'Máy chủ phản hồi quá lâu. Bạn bấm Thử lại sau giây lát.'
const isRead = (fn: string) => /^(get|list)[A-Z]/.test(fn)

export function withReadTimeout<T>(fn: string, promise: Promise<T>, ms = READ_RPC_TIMEOUT_MS): Promise<T> {
  if (!isRead(fn) || typeof window === 'undefined') return promise
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(RPC_TIMEOUT_MESSAGE)), ms) })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export async function rpc<T>(module: string, fn: string, args: unknown[]): Promise<T> {
  const localToken = getClientLocalToken()
  const res = await withReadTimeout(fn, workosRpc({
    data: { module, fn, args, ...(localToken ? { localToken } : {}) },
    ...(localToken ? { headers: { 'x-workos-local-token': localToken } } : {}),
  }))
  if (!res.ok) throw new Error(res.error)
  return JSON.parse(res.json) as T
}

/** Multipart bytes travel through the same authenticated registry dispatch as other data. */
export async function uploadReviewFile(file: File, scope: { code: string } | { reviewToken: string }) {
  const data = new FormData()
  data.set('file', file)
  if ('code' in scope) data.set('code', scope.code)
  else data.set('reviewToken', scope.reviewToken)
  const localToken = getClientLocalToken()
  if (localToken) data.set('localToken', localToken)
  const result = await workosRpc({ data: data as unknown as RpcInput })
  if (!result.ok) throw new Error(result.error)
  return JSON.parse(result.json) as import('./lib/review-attachment').ReviewAttachment
}
