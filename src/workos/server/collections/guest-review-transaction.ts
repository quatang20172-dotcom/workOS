import { assertReviewLinkState, type ReviewLinkClaims, type ReviewLinkState } from './review-link-policy'
import type { ReviewRound } from './review-round-policy'
import { planReviewTransaction, type ReviewCommand, type ReviewDocument } from './review-transaction'
import { validateProofAnnotation } from './proof-annotation-policy'
import { validateReviewTimecode } from './review-timecode'
import type { ProofContext } from '@/workos/lib/proof-annotation'

export type GuestAnnotation = {
  assetId: string; text: string; kind: 'pin' | 'region' | 'timecode'; x: number; y: number
  timeSec?: number; endSec?: number; page?: number
  region?: { width?: number; height?: number; proof?: ProofContext }
}
type Asset = { id: string; order: string; version: number; kind: string; label: string; mimeType: string; durationSec?: number }
type GuestRound = ReviewRound & { reviewLink?: ReviewLinkState; guestDecisionNonce?: string }
type GuestCommand = { claims: ReviewLinkClaims; name: string; note: string; decision: 'approved' | 'changes_requested'; annotations: GuestAnnotation[]; expected: ReviewDocument; qrTtlMin: number }

export function validateGuestAnnotations(annotations: GuestAnnotation[], order: string, version: number, assetFor: (id: string) => Asset | undefined) {
  if (!Array.isArray(annotations) || annotations.length > 20 || Buffer.byteLength(JSON.stringify(annotations)) > 1400000) throw new Error('Có quá nhiều dữ liệu góp ý.')
  return annotations.map(annotation => {
    const asset = assetFor(annotation.assetId)
    if (!asset || String(asset.order) !== order || asset.version !== version || asset.kind !== 'preview' || !['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf'].includes(asset.mimeType)) throw new Error('Tệp không thuộc bản nháp đang duyệt.')
    if (!annotation.text.trim() || annotation.text.length > 1200 ||
      (annotation.page !== undefined && (asset.mimeType !== 'application/pdf' || !Number.isInteger(annotation.page) || annotation.page < 1 || annotation.page > 10000))) throw new Error('Góp ý hoặc trang PDF không hợp lệ.')
    validateReviewTimecode(annotation, asset, order, version)
    validateProofAnnotation(annotation, asset, order, version)
    if (asset.mimeType === 'video/mp4' && annotation.kind !== 'timecode') throw new Error('Góp ý video cần có mốc thời gian.')
    return asset
  })
}

export function planGuestReview(order: ReviewDocument, round: GuestRound | undefined, command: GuestCommand, stamp: string, assetFor: (id: string) => Asset | undefined) {
  const { claims, annotations, decision, expected, qrTtlMin } = command
  const name = command.name.trim(), note = command.note.trim()
  if (!round || claims.order !== order.id || claims.round !== round.id || round.order !== order.id || round.stage !== 'client' || !['approved', 'changes_requested'].includes(decision) || !name || name.length > 100 || note.length > 1200) throw new Error('Link hoặc quyết định duyệt không hợp lệ.')
  if (!Number.isFinite(claims.expires) || claims.expires <= Date.parse(stamp)) throw new Error('Link duyệt đã hết hạn.')
  assertReviewLinkState(claims, round.reviewLink)
  if (round.status !== 'pending') {
    if (round.status === decision && round.guestDecisionNonce === claims.nonce) return { round, writes: [] }
    throw new Error('Vòng duyệt đã có quyết định.')
  }
  if (order.status !== 'active' || order.jobState !== 'client_review' || !order.customer || round.version !== order.version) throw new Error('Vòng duyệt không còn nhận phản hồi.')
  const assets = validateGuestAnnotations(annotations, order.id, round.version, assetFor)
  const review: ReviewCommand = { operation: 'decide', actor: String(order.customer), decision, expected, qrTtlMin, note: [`${name} · qua link duyệt`, note].filter(Boolean).join('\n') }
  const result = planReviewTransaction(order, [round], round, review, stamp)
  const savedRound = { ...result.round, guestDecisionNonce: claims.nonce }
  for (const write of result.writes) if (write.collection === 'review-rounds') write.data.guestDecisionNonce = claims.nonce
  annotations.forEach((annotation, index) => {
    const id = `review-guest-${round.id}-${index + 1}`
    result.writes.push({ collection: 'review-comments', id, data: { ...annotation, id, order: order.id, round: round.id, version: round.version, customer: order.customer, authorRole: 'client',
      assetKey: '0', assetLabel: `${assets[index].label ?? 'Bản nháp'}${annotation.page === undefined ? '' : ` · trang ${annotation.page}`}`, viewport: annotation.region?.proof?.preset ?? 'desktop',
      region: { ...annotation.region, metadata: { source: 'guest', guestName: name } }, text: `${name}: ${annotation.text}`, status: 'open', replies: [], createdAt: stamp, updatedAt: stamp } })
  })
  return { round: savedRound, writes: result.writes }
}
