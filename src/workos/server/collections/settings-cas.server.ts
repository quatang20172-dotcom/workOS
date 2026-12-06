import { getBackendAdmin } from '../local-backend.server'
import { APIError } from '../payload-lite'
import type { SettingsMutation } from './settings-cas'

export async function readStudioSettingsRaw(): Promise<Record<string, unknown>> {
  const db = await getBackendAdmin()
  const { data, error } = await db.from('app_globals').select('data').eq('slug', 'studio-settings').maybeSingle()
  if (error) throw new APIError(error.message)
  return data?.data ?? {}
}

export async function writeStudioSettings(changes: SettingsMutation[]): Promise<Record<string, any>> {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_settings_cas', { p_changes: changes })
  if (error) throw new APIError(error.message, error.code === '40001' || error.message.includes('đã thay đổi') ? 409 : 500)
  return data
}
