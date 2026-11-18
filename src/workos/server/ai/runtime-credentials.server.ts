import { getPayloadClient } from '@/workos/lib/payload'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

function key() {
  const raw = process.env['RUNTIME_CREDENTIAL_ENCRYPTION_KEY']
  if (!raw) throw new Error('Chưa cấu hình bảo mật lưu khóa runtime.')
  return createHash('sha256').update(raw).digest()
}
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
export async function storedRuntimeToken(runtimeId: string) {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'runtime-credentials', overrideAccess: true, depth: 0, limit: 1, where: { id: { equals: runtimeId } } })
  const record = result.docs[0] as { ciphertext?: string } | undefined
  return record?.ciphertext ? openRuntimeToken(record.ciphertext, runtimeId) : ''
}
export async function storeRuntimeToken(runtimeId: string, token: string) {
  const payload = await getPayloadClient(); const ciphertext = sealRuntimeToken(token, runtimeId)
  const result = await payload.find({ collection: 'runtime-credentials', overrideAccess: true, depth: 0, limit: 1, where: { id: { equals: runtimeId } } })
  const data = { id: runtimeId, ciphertext }
  if (result.docs.length) await payload.update({ collection: 'runtime-credentials', id: runtimeId, data, overrideAccess: true })
  else await payload.create({ collection: 'runtime-credentials', data, overrideAccess: true })
}