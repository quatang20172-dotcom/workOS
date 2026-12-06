export type ReviewAttachment = { id: string; name: string; mimeType: string; size?: number }
export const reviewAttachmentTypes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'] as const
export const reviewAttachmentLimit = 5 * 1024 * 1024
