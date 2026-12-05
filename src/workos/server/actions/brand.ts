import type { AgentRun } from '@/workos/lib/modules'
import { checkBrandDraft, orderCostLedger, orderAiCap } from '../collections/brand-assistant-policy'
import { assistantOrder } from '../collections/order-assistant.server'
import { z } from 'zod'
import { getPayloadClient } from '@/workos/lib/payload'
import { brandKitInput, type BrandKit } from '@/workos/lib/brand-kit'
import { APIError } from '../payload-lite'
import { authorizedKit, brandActor, customerKits, digestForKit, validateBrandAssets } from '../collections/brand-service.server'

export async function listBrandKits(customer?: string): Promise<BrandKit[]> {
  const scope = await brandActor(customer)
  if (!scope.customer) throw new APIError('Chọn khách hàng.', 400)
  return customerKits(scope.customer)
}
export async function getBrandKit(id: string): Promise<BrandKit> {
  const { kit } = await authorizedKit(z.string().max(100).parse(id))
  return (await customerKits(kit.customer)).find(k => k.id === kit.id)!
}
export async function saveBrandKit(input: unknown, id?: string): Promise<BrandKit> {
  const encoded = JSON.stringify(input)
  if (!encoded || encoded.length > 40000) throw new APIError('Thông tin thương hiệu quá lớn.', 400)
  const data = brandKitInput.parse(input)
  const { user } = await brandActor(data.customer, true)
  const payload = await getPayloadClient()
  const customer = await payload.findByID({ collection: 'users', id: data.customer, depth: 0, overrideAccess: true }) as { role: string; active?: boolean }
  if (customer.role !== 'customer' || customer.active === false) throw new APIError('Khách hàng không hợp lệ.', 400)
  if (id) {
    const { kit } = await authorizedKit(id, true)
    if (kit.customer !== data.customer) throw new APIError('Không thể đổi chủ thương hiệu.', 400)
  }
  await validateBrandAssets({ ...data, id: id ?? '' })
  const options = { collection: 'brand-kits', data: { ...data, isDefault: false }, user, overrideAccess: false, depth: 0, context: { trustedBrandWrite: true } }
  const kit = (id ? await payload.update({ ...options, id }) : await payload.create(options)) as BrandKit
  if (data.isDefault && data.status === 'active') await setDefaultBrandKit(kit.id)
  return getBrandKit(kit.id)
}
export async function setDefaultBrandKit(id: string) {
  const { kit, payload } = await authorizedKit(id, true)
  if (kit.status !== 'active') throw new APIError('Chỉ thương hiệu đang hoạt động được làm mặc định.', 400)
  // Deterministic ID means concurrent selections still yield one effective default.
  await payload.create({ collection: 'brand-defaults', data: { id: kit.customer, customer: kit.customer, kit: kit.id }, overrideAccess: true })
  return { ok: true }
}
export async function archiveBrandKit(id: string) {
  const { kit, user, payload } = await authorizedKit(id, true)
  await payload.update({ collection: 'brand-kits', id, data: { archived: true, isDefault: false }, user, overrideAccess: false, context: { trustedBrandWrite: true }, depth: 0 })
  return { ok: true, id: kit.id }
}
export async function brandKitDigest(id: string) {
  return digestForKit((await authorizedKit(id)).kit)
}
export async function uploadBrandMedia(input: unknown) {
  const data = z.object({ customer: z.string().max(100), name: z.string().min(1).max(120), dataUrl: z.string().max(2800000) }).parse(input)
  await brandActor(data.customer, true)
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.dataUrl)
  if (!match) throw new APIError('Chọn ảnh PNG, JPEG hoặc WebP, tối đa 2 MB.', 400)
  const bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0))
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) throw new APIError('Ảnh tối đa 2 MB.', 400)
  const payload = await getPayloadClient()
  const asset = await payload.create({ collection: 'brand-media', data: { customer: data.customer }, file: { data: bytes, mimetype: match[1], name: `${crypto.randomUUID()}.${match[1] === 'image/jpeg' ? 'jpg' : match[1].slice(6)}`, size: bytes.length }, overrideAccess: true, depth: 0 }) as { id: string }
  return { id: asset.id }
}
export async function getBrandMediaUrl(kitId: string, mediaId: string) {
  const { kit, payload } = await authorizedKit(kitId)
  if (![...kit.logos.map(l => l.media), ...kit.references.map(r => r.media)].includes(mediaId)) throw new APIError('Không tìm thấy tệp.', 404)
  const asset = await payload.findByID({ collection: 'brand-media', id: mediaId, overrideAccess: true, depth: 0 }) as { customer: string; storagePath: string }
  if (asset.customer !== kit.customer) throw new APIError('Không tìm thấy tệp.', 404)
  return { url: await payload.signedUrl(asset.storagePath, 300) }
}

// Order context stays behind the same RPC module as the Brand Kit editor.
export async function getOrderBrandAssistant(code: string) {
  const { order, payload } = await assistantOrder(code)
  const runs = await payload.find({ collection: 'agent-runs', where: { order: { equals: order.id } }, overrideAccess: true, depth: 0, limit: 0, sort: '-createdAt' })
  return {
    missing: !order.brandSnapshot,
    digest: order.brandSnapshot ? await digestForKit(order.brandSnapshot, false, true) : String(order.brandDigest || ''),
    ledger: orderCostLedger(runs.docs as unknown as AgentRun[], order.id, order.aiCostCapUsd),
  }
}
export async function checkOrderBrandDraft(code: string, draft: string) {
  const text = z.string().trim().min(1).max(30000).parse(draft)
  const { order } = await assistantOrder(code)
  return { issues: checkBrandDraft(text, order.brandSnapshot), advisoryOnly: true as const }
}
export async function setOrderAiCostCap(code: string, capUsd: number | null) {
  const value = orderAiCap.parse(capUsd)
  const { order, payload, user } = await assistantOrder(code, true)
  await payload.update({ collection: 'orders', id: order.id, data: { aiCostCapUsd: value }, user, overrideAccess: false, depth: 0 })
  return { ok: true as const }
}
