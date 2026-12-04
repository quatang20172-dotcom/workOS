import { briefFormSchema, validateBrief, cleanBriefAnswers, briefToText, visibleFields, type BriefAnswers } from '@/workos/lib/brief-form'
import { serviceBriefForm } from '@/workos/lib/brief-templates'
import { getPayloadClient } from '@/workos/lib/payload'
import { quoteBrand } from './brand-service.server'
import { APIError } from '../payload-lite'

export async function prepareBrief(service: { code: string; briefForm?: unknown }, customer: string, answers: unknown, version?: unknown) {
  const form = briefFormSchema.parse(serviceBriefForm(service.code, service.briefForm) ?? { version: 1, fields: [] })
  if (!form.fields.length && answers === undefined) return undefined
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) || JSON.stringify(answers).length > 50000) throw new APIError('Vui lòng điền form brief theo dịch vụ.', 400)
  if (version !== form.version) throw new APIError('Form đã thay đổi. Vui lòng tải lại dịch vụ.', 400)
  const values = answers as Record<string, unknown>
  const errors = validateBrief(form, values)
  if (Object.keys(errors).length) throw new APIError(JSON.stringify(errors), 400)
  const cleaned = cleanBriefAnswers(form, values)
  const payload = await getPayloadClient()
  let brandKit: string | undefined
  for (const field of visibleFields(form, cleaned)) {
    const value = cleaned[field.key]
    if (!value) continue
    if (field.type === 'file') {
      const asset = await payload.findByID({ collection: 'brief-media', id: String(value), overrideAccess: true, depth: 0 }) as { customer: string; mimeType?: string; filesize?: number }
      if (asset.customer !== customer) throw new APIError('Tệp không thuộc khách hàng.', 403)
      if (field.accept && !field.accept.split(',').map(v => v.trim()).some(mime => mime === asset.mimeType || (mime.endsWith('/*') && asset.mimeType?.startsWith(mime.slice(0, -1))))) throw new APIError(`Tệp không đúng định dạng: ${field.label}`, 400)
    }
    if (field.type === 'brand_kit') {
      if (brandKit && brandKit !== value) throw new APIError('Chỉ chọn một bộ thương hiệu cho yêu cầu.', 400)
      brandKit = (await quoteBrand(customer, String(value)))?.id
    }
  }
  return { briefAnswers: cleaned as BriefAnswers, briefFormVersion: form.version, briefFormSnapshot: form, brief: briefToText(form, cleaned), ...(brandKit ? { brandKit } : {}) }
}

// The caller must first authorize the order through the normal work action.
export async function executionBrief(order: { customer: string; briefAnswers?: BriefAnswers; briefFormSnapshot?: unknown; briefFormVersion?: number }) {
  if (!order.briefAnswers) return ''
  const form = briefFormSchema.parse(order.briefFormSnapshot)
  const payload = await getPayloadClient()
  const links: Record<string, string> = {}
  for (const field of visibleFields(form, order.briefAnswers)) {
    if (field.type !== 'file' || !order.briefAnswers[field.key]) continue
    const asset = await payload.findByID({ collection: 'brief-media', id: String(order.briefAnswers[field.key]), overrideAccess: true, depth: 0 }) as { customer: string; storagePath: string }
    if (asset.customer !== String(order.customer)) throw new APIError('Tư liệu không thuộc đơn hàng.', 403)
    links[field.key] = await payload.signedUrl(asset.storagePath, 300)
  }
  return `\nBrief có cấu trúc:\n${JSON.stringify({ version: order.briefFormVersion, answers: order.briefAnswers })}\nTư liệu riêng tư (link có hạn 5 phút):\n${JSON.stringify(links)}`
}
