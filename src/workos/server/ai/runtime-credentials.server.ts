import { getPayloadClient } from '@/workos/lib/payload'
import { maskSecret } from '@/workos/lib/integrations'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

// One server-only vault for runtime, MCP and integration secrets: AES-256-GCM with the secret's id as AAD,
// stored in the `runtime-credentials` collection (no client access). Only `hint` (last 4 chars) is ever read back to the UI.
function key() {
  const raw = process.env['RUNTIME_CREDENTIAL_ENCRYPTION_KEY']
  if (!raw) throw new Error('Chưa cấu hình bảo mật lưu khóa runtime.')
  return createHash('sha256').update(raw).digest()
}
export function vaultReady() { return Boolean(process.env['RUNTIME_CREDENTIAL_ENCRYPTION_KEY']) }
export function sealRuntimeToken(token: string, runtimeId: string) {
  const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(runtimeId))
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64')
}
export function openRuntimeToken(value: string, runtimeId: string) {
  const data = Buffer.from(value, 'base64'); const decipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0,12))
  decipher.setAAD(Buffer.from(runtimeId)); decipher.setAuthTag(data.subarray(12,28))
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
}
async function record(runtimeId: string) {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'runtime-credentials', overrideAccess: true, depth: 0, limit: 1, where: { id: { equals: runtimeId } } })
  return result.docs[0] as { ciphertext?: string; hint?: string; rotatedAt?: string } | undefined
}
export async function storedRuntimeToken(runtimeId: string) {
  const doc = await record(runtimeId)
  return doc?.ciphertext ? openRuntimeToken(doc.ciphertext, runtimeId) : ''
}
export async function storeRuntimeToken(runtimeId: string, token: string) {
  const payload = await getPayloadClient(); const ciphertext = sealRuntimeToken(token, runtimeId)
  const existing = await record(runtimeId)
  const data = { id: runtimeId, ciphertext, hint: maskSecret(token), rotatedAt: new Date().toISOString() }
  if (existing) await payload.update({ collection: 'runtime-credentials', id: runtimeId, data, overrideAccess: true })
  else await payload.create({ collection: 'runtime-credentials', data, overrideAccess: true })
}
/** Removes a stored secret entirely (disconnect). Returns whether one existed. */
export async function deleteRuntimeToken(runtimeId: string) {
  if (!(await record(runtimeId))) return false
  await (await getPayloadClient()).delete({ collection: 'runtime-credentials', id: runtimeId, overrideAccess: true })
  return true
}
/**
 * Masked hint for a stored secret. Older records have no stored hint, so it is derived server-side by opening the
 * secret and masking it; the value itself never leaves this function. Unreadable records report that instead.
 */
export async function secretHint(runtimeId: string): Promise<{ stored: boolean; hint: string | null; readable: boolean }> {
  const doc = await record(runtimeId)
  if (!doc?.ciphertext) return { stored: false, hint: null, readable: false }
  if (doc.hint) return { stored: true, hint: doc.hint, readable: true }
  try { return { stored: true, hint: maskSecret(openRuntimeToken(doc.ciphertext, runtimeId)), readable: true } } catch { return { stored: true, hint: null, readable: false } }
}
