import { readWorkflowDocument, serializeWorkflow, writeWorkflowDocument } from '../collections/workflow-storage.server'
import { z } from 'zod'
import { briefFormSchema } from '@/workos/lib/brief-form'
import { getPayloadClient } from '@/workos/lib/payload'
import { appAuth } from '@/workos/lib/app-auth'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { brandActor } from '../collections/brand-service.server'
import { APIError } from '../payload-lite'

export async function saveServiceBriefForm(code: string, input: unknown) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || !hasStaffPermission(user, 'services.manage')) throw new APIError('Bạn không có quyền sửa dịch vụ.', 403)
  const form = briefFormSchema.parse(input)
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'services', where: { code: { equals: code } }, user, overrideAccess: false, depth: 0, limit: 1 })
  if (!result.docs[0]) throw new APIError('Không tìm thấy dịch vụ.', 404)
  await payload.update({ collection: 'services', id: result.docs[0].id, data: { briefForm: form }, user, overrideAccess: false, depth: 0 })
  return form
}

export async function uploadBriefMedia(input: unknown) {
  const data = z.object({ customer: z.string().max(100), dataUrl: z.string().max(14000000) }).parse(input)
  await brandActor(data.customer, true)
  const match = /^data:(image\/(?:png|jpeg|webp)|video\/mp4|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.dataUrl)
  if (!match) throw new APIError('Chọn PNG, JPEG, WebP, MP4 hoặc PDF (tối đa 10 MB).', 400)
  const bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0))
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new APIError('Tệp tối đa 10 MB.', 400)
  const payload = await getPayloadClient()
  const extension = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'application/pdf': 'pdf' } as Record<string, string>)[match[1]]
  const asset = await payload.create({ collection: 'brief-media', data: { customer: data.customer }, file: { data: bytes, mimetype: match[1], size: bytes.length, name: `${crypto.randomUUID()}.${extension}` }, overrideAccess: true, depth: 0 }) as { id: string }
  return { id: asset.id }
}

export async function getBriefMediaUrl(orderCode: string, mediaId: string) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'orders', where: { code: { equals: orderCode } }, user, overrideAccess: false, depth: 0, limit: 1 })
  const order = result.docs[0]
  if (!order || !Object.values(order.briefAnswers ?? {}).includes(mediaId)) throw new APIError('Không tìm thấy tệp.', 404)
  await brandActor(String(order.customer))
  const asset = await payload.findByID({ collection: 'brief-media', id: mediaId, overrideAccess: true, depth: 0 }) as { customer: string; storagePath: string }
  if (asset.customer !== String(order.customer)) throw new APIError('Không tìm thấy tệp.', 404)
  return { url: await payload.signedUrl(asset.storagePath, 300) }
}

/** Explicit sharing only; local autosave never calls this action. No quote or execution is created. */
export async function shareBriefDraft(input: unknown) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.collection !== 'users' || user.role !== 'customer') throw new APIError('Bạn cần đăng nhập bằng tài khoản khách hàng.', 403)
  await brandActor(user.id, true)
  const value = z.object({ serviceCode: z.string().trim().min(1).max(100), code: z.string().max(100), brand: z.string().trim().max(160), brief: z.string().max(16000), active: z.boolean() }).strict().parse(input)
  const payload = await getPayloadClient()
  const services = await payload.find({ collection: 'services', where: { code: { equals: value.serviceCode } }, overrideAccess: true, depth: 0, limit: 1 })
  const service = services.docs.find(s => s.code === value.serviceCode)
  if (!service || value.active && !service.active) throw new APIError('Dịch vụ không còn khả dụng.', 400)
  if (value.active && (!value.brand || !value.brief.trim())) throw new APIError('Bạn hãy nhập thương hiệu và ít nhất một nội dung brief trước khi chia sẻ.', 400)
  await serializeWorkflow(async () => {
    const id = `brief:${user.id}:${service.id}`
    const previous = await readWorkflowDocument(id)
    await writeWorkflowDocument(id, previous, { kind: 'shared_brief', customer: user.id, service: service.id, code: value.code,
      brand: value.active ? value.brand : '', brief: value.active ? value.brief : '', active: value.active,
      createdAt: previous?.active ? previous.createdAt : new Date().toISOString(), updatedAt: new Date().toISOString() })
  })
  return { ok: true }
}
