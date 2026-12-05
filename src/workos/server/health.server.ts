import { getBackendAdmin, isLocalBackendMode } from './local-backend.server'

export async function checkHealth() {
  let supabase: 'reachable' | 'unreachable' | 'not-configured' = 'not-configured'
  if (!isLocalBackendMode()) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const admin = await getBackendAdmin()
      const result = await Promise.race([
        admin.from('app_globals').select('slug').limit(1),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3000) }),
      ])
      supabase = result.error ? 'unreachable' : 'reachable'
    } catch { supabase = 'unreachable' }
    finally { if (timer) clearTimeout(timer) }
  }
  const ok = supabase === 'reachable'
  return { ok, status: ok ? 'healthy' : 'degraded', dependencies: { supabase, agentRunConfigured: Boolean(process.env.AGENTRUN_API_KEY?.trim() && process.env.AGENTRUN_AGENT_ID?.trim()) }, timestamp: new Date().toISOString() }
}
