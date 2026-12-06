import type { User } from '../types'
import type { Payload } from '../payload-lite'
import { chatQuoteId } from './chat-send'

export type QuoteInput = {
  code: string
  serviceCode: string
  brand: string
  brandKit?: string
  brief: string
  briefAnswers?: Record<string, unknown>
  briefFormVersion?: number
  options: string[]
  rush: boolean
}

export async function chatQuoteInput(payload: Payload, user: User, input: QuoteInput) {
  if (!input.code || !input.brand.trim() || input.brand.length > 160 || (!input.brief.trim() && !input.briefAnswers) || input.brief.length > 4000) {
    return { ok: false, error: 'Thông tin báo giá không hợp lệ.' } as const
  }
  const existing = await payload.find({
    collection: 'quotes',
    where: { code: { equals: input.code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  if (existing.docs[0]) return { ok: true, existing: existing.docs[0] } as const
  const services = await payload.find({
    collection: 'services',
    where: { code: { equals: input.serviceCode }, active: { equals: true } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
  })
  const service = services.docs[0]
  if (!service) return { ok: false, error: 'Dịch vụ không còn hoạt động.' } as const
  return { ok: true, data: {
      id: chatQuoteId(user.id, input.code),
      code: input.code,
      customer: user.id,
      service: service.id,
      brand: input.brand.trim(),
      brandKit: input.brandKit,
      brief: input.brief.trim() || 'Brief theo dịch vụ',
      briefAnswers: input.briefAnswers,
      briefFormVersion: input.briefFormVersion,
      options: input.options.map((code) => ({ code, label: '', price: 0 })),
      rush: input.rush,
      subtotal: 0,
      total: 0,
      depositAmount: 0,
      includedRevisions: 0,
      status: 'sent',
      expiresAt: new Date().toISOString(),
    } } as const
}
