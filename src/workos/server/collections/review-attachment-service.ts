import type { Payload, File } from '../payload-lite'
import type { User } from '../types'
import { reviewAttachmentLimit, reviewAttachmentTypes, type ReviewAttachment } from '@/workos/lib/review-attachment'

type Order = { id: string; customer: string; code: string }
export async function storeReviewAttachment(payload: Payload, order: Order, file: File, user?: User): Promise<ReviewAttachment> {
  if (!file || !(file.data instanceof Uint8Array) || !file.data.length || file.data.length > reviewAttachmentLimit || file.size !== file.data.length || !reviewAttachmentTypes.some(type => type === file.mimetype)) throw new Error('Bạn chọn ảnh PNG/JPEG/WebP hoặc PDF tối đa 5 MB.')
  const name = String(file.name).replace(/[\\/\x00-\x1f]/g, '_').slice(0, 120) || 'attachment'
  const media = await payload.create({ collection: 'review-media', data: { customer: order.customer, order: order.id, alt: name }, file: { ...file, name }, user, overrideAccess: true, depth: 0 })
  return { id: String(media.id), name, mimeType: file.mimetype, size: file.size }
}
export async function checkedReviewAttachment(payload: Payload, order: string, id?: string): Promise<ReviewAttachment | undefined> {
  if (id === undefined) return undefined
  if (typeof id !== 'string' || !id || id.length > 300) throw new Error('Tệp đính kèm không hợp lệ.')
  const media = await payload.findByID({ collection: 'review-media', id, overrideAccess: true, depth: 0 })
  if (String(media.order) !== order || !media.storagePath) throw new Error('Tệp không thuộc đơn hàng này.')
  return { id: String(media.id), name: String(media.alt || media.filename || 'Tệp đính kèm'), mimeType: String(media.mimeType), ...(typeof media.filesize === 'number' ? { size: media.filesize } : {}) }
}
export async function reviewAttachmentUrl(payload: Payload, order: string, replies: { attachment?: ReviewAttachment }[], id: string) {
  if (!replies.some(reply => reply.attachment?.id === id)) throw new Error('Tệp không thuộc trả lời này.')
  await checkedReviewAttachment(payload, order, id)
  const media = await payload.findByID({ collection: 'review-media', id, overrideAccess: true, depth: 0 })
  return { url: await payload.signedUrl(media.storagePath, 300), ...(typeof media.filesize === 'number' ? { size: media.filesize } : {}) }
}
