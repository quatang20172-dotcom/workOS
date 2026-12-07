import { z } from 'zod'
export const deliveryInput = z.object({
  code: z.string().min(1), kind: z.enum(['preview', 'original']),
  label: z.string().trim().min(2).max(160),
  durationSec: z.number().finite().nonnegative().optional(),
  upload: z.object({ name: z.string().min(1).max(180), type: z.string().max(100), dataUrl: z.string().max(14_000_000) }),
})
export const canReadOriginal = (order: { status: string; paid: number; total: number }) => order.status === 'completed' && order.paid >= order.total
export const customerPreviewVisible = (state: string) => ['client_review', 'revision_requested', 'accepted', 'completed'].includes(state)
export const deliveryMimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/zip', 'video/mp4', 'text/plain']
/** 'agent-draft': a file an agent run wrote. Internal only; staff promote it to a 'preview' before any review. */
export type OrderAsset = { id: string; label: string; kind: 'preview' | 'original' | 'agent-draft'; source?: string; version: number; filename: string; mimeType: string; filesize: number; durationSec?: number; url?: string
  /** A server or uploaded full-page screenshot of a website draft. */
  capture?: import('./proof-annotation').PageCapture
  /** A rendered page image of a PDF draft. */
  pdfAsset?: string; page?: number }