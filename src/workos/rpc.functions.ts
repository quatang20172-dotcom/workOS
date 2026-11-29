import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'

type RpcInput = { module: string; fn: string; args: unknown[] }

export const workosRpc = createServerFn({ method: 'POST' })
  .inputValidator((input: RpcInput) => {
    if (!input || typeof input.module !== 'string' || typeof input.fn !== 'string' || !Array.isArray(input.args)) throw new Error('Invalid request')
    return input
  })
  .handler(async ({ data }) => {
    const [{ registry }, { authStore }, { getBackendAdmin }] = await Promise.all([
      import('./server/registry'),
      import('./lib/app-auth'),
      import('./server/local-backend.server'),
    ])
    const mod = registry[data.module]
    const fn = mod && Object.prototype.hasOwnProperty.call(mod, data.fn) ? mod[data.fn] : undefined
    if (typeof fn !== 'function') throw new Error('Unknown action')

    const reqHeaders = getRequest().headers
    const localToken = reqHeaders.get('x-workos-local-token') ?? ''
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
      console.error(`[workos] ${data.module}.${data.fn}`, error)
      return { ok: false as const, error: error instanceof Error ? error.message : 'Đã có lỗi xảy ra.' }
    }
  })

export async function rpc<T>(module: string, fn: string, args: unknown[]): Promise<T> {
  const localToken = typeof window !== 'undefined' ? window.sessionStorage?.getItem('workos_local_token') : null
  const res = await workosRpc({
    data: { module, fn, args },
    ...(localToken ? { headers: { 'x-workos-local-token': localToken } } : {}),
  })
  if (!res.ok) throw new Error(res.error)
  return JSON.parse(res.json) as T
}
