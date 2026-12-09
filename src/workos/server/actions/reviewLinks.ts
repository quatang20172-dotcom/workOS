import { saveReviewRead } from '../collections/review-read-service'
import { reviewUnread } from '../collections/review-thread-policy'
import type { File } from '../payload-lite'
import { checkedReviewAttachment, storeReviewAttachment, reviewAttachmentUrl } from '../collections/review-attachment-service'
import { checkedReviewMentions, reviewParticipants } from '../collections/review-mention-policy'
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { getBackendAdmin } from '../local-backend.server'
import { assertReviewLinkState, signReviewLink, verifyReviewLink } from '../collections/review-link-policy'
import { planReviewDecision, type ReviewRound } from '../collections/review-round-policy'
import { validateProofAnnotation } from '../collections/proof-annotation-policy'
import { canChangeClientThread, type ProofContext } from '@/workos/lib/proof-annotation'
import { validateReviewTimecode } from '../collections/review-timecode'
import { commitReviewDecision } from '../collections/review-acceptance.server'
import { syncWorkflowAfterDecision } from '../collections/workflow-review-sync.server'
import { acceptsCurrentRound, isGuestApprovalReplay } from '../collections/review-acceptance-policy'

const roundInput = z.object({ code: z.string().trim().min(1).max(100), roundId: z.string().min(1).max(300) })
async function managedRound(input: unknown) {
  const data = roundInput.parse(input)
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false || !(hasStaffPermission(user, 'work.manage') || hasStaffPermission(user, 'approvals.manage'))) throw new Error('Bạn không có quyền tạo hoặc thu hồi link duyệt.')
  const payload = await getPayloadClient()
  const orders = await payload.find({ collection: 'orders', where: { code: { equals: data.code } }, user, overrideAccess: false, depth: 0, limit: 1 })
  const order = orders.docs[0]
  if (!order) throw new Error('Không tìm thấy đơn hàng.')
  const round = await payload.findByID({ collection: 'review-rounds', id: data.roundId, overrideAccess: true, depth: 0 })
  if (String(round.order) !== String(order.id) || round.stage !== 'client') throw new Error('Không tìm thấy vòng khách duyệt.')
  return { payload, order, round }
}
async function compareRound(round: Record<string, unknown> & { id: string }, next: Record<string, unknown>) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_compare_document', { p_collection: 'review-rounds', p_id: round.id, p_expected: round, p_next: next })
  if (error || data !== true) throw new Error('Vòng duyệt vừa thay đổi. Vui lòng tải lại.')
}
export async function createReviewLink(input: unknown) {
  const { order, round } = await managedRound(input)
  if (round.status !== 'pending' || round.version !== order.version || order.jobState !== 'client_review' || order.status !== 'active') throw new Error('Vòng duyệt không còn nhận phản hồi.')
  const { token, claims } = signReviewLink(String(order.id), String(round.id))
  await compareRound(round, { ...round, reviewLink: { nonce: claims.nonce, expires: claims.expires }, updatedAt: new Date().toISOString() })
  return { token, expiresAt: new Date(claims.expires).toISOString() }
}
export async function revokeReviewLink(input: unknown) {
  const { round } = await managedRound(input)
  await compareRound(round, { ...round, reviewLink: null, updatedAt: new Date().toISOString() })
  return { ok: true }
}
async function publicContext(token: string, allowApprovalReplay = false) {
  const claims = verifyReviewLink(token)
  const payload = await getPayloadClient()
  // Both ids come from the signed link: read the round and the order together. The order is only
  // used after the round checks below pass.
  const orderLookup = payload.findByID({ collection: 'orders', id: claims.order, overrideAccess: true, depth: 0 }).then(order => ({ order }), (error: unknown) => ({ error }))
  let round
  try { round = await payload.findByID({ collection: 'review-rounds', id: claims.round, overrideAccess: true, depth: 0 }) }
  catch { throw new Error('Link duyệt không còn khả dụng.') }
  assertReviewLinkState(claims, round.reviewLink)
  if (String(round.order) !== claims.order || round.stage !== 'client') throw new Error('Link duyệt không hợp lệ.')
  const replay = allowApprovalReplay && isGuestApprovalReplay(round, claims.nonce)
  if (!replay && round.status !== 'pending') throw new Error(round.status === 'changes_requested' ? 'Vòng duyệt đã gửi yêu cầu sửa.' : 'Vòng duyệt đã được duyệt.')
  const lookedUp = await orderLookup
  if ('error' in lookedUp) throw lookedUp.error
  const order = lookedUp.order
  const acceptsDecision = replay ? String(order.customer) === String(round.decidedBy) : acceptsCurrentRound(order, round)
  if (String(order.id) !== claims.order || !acceptsDecision) throw new Error('Vòng duyệt không còn nhận phản hồi.')
  return { payload, round, order, claims, replay }
}
export async function getPublicReview(token: string) {
  const { payload, round, order, claims } = await publicContext(token)
  const found = await payload.find({ collection: 'order-assets', where: { and: [{ order: { equals: order.id } }, { version: { equals: round.version } }, { kind: { equals: 'preview' } }] }, overrideAccess: true, depth: 0, limit: 0 })
  const assets = await Promise.all(found.docs.filter(a => String(a.order) === String(order.id) && a.version === round.version && a.kind === 'preview' && a.storagePath && ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf'].includes(a.mimeType)).map(async a => ({ id: String(a.id), label: String(a.label), mimeType: String(a.mimeType), durationSec: a.durationSec as number | undefined, ...(a.capture ? { capture: a.capture as import('@/workos/lib/proof-annotation').PageCapture } : {}), ...(a.source === 'pdf-page' ? { pdfAsset: String(a.pdfAsset), page: Number(a.page) } : {}), url: await payload.signedUrl(a.storagePath, 300) })))
  // Only explicitly client-round comments are shared; internal QC threads remain private.
  const comments = await payload.find({ collection: 'review-comments', where: { and: [{ order: { equals: order.id } }, { round: { equals: round.id } }] }, overrideAccess: true, depth: 0, limit: 500 })
  const threads = comments.docs.filter(c => String(c.order) === String(order.id) && String(c.round) === String(round.id) && c.version === round.version).map(c => ({ id: commentKey(c.id), unread: reviewUnread(c.replies ?? [], c.region?.metadata?.reads, `link:${claims.nonce}`), text: String(c.text), x: Number(c.x), y: Number(c.y), kind: c.kind as 'pin' | 'region' | 'timecode', timeSec: c.timeSec as number | undefined, endSec: c.endSec as number | undefined, page: c.page as number | undefined, assetId: String(c.assetId ?? ''), assetLabel: String(c.assetLabel ?? 'Bản nháp'), status: String(c.status ?? 'open'), proof: c.region?.proof as ProofContext | undefined, region: c.region?.width != null && c.region?.height != null ? { x: c.x, y: c.y, width: c.region.width, height: c.region.height } : undefined, replies: (c.replies ?? []).map((r: { text: string; from: string; sentAt: string; attachment?: import('@/workos/lib/review-attachment').ReviewAttachment }, i: number) => ({ id: `${c.id}-${i}`, text: r.text, from: r.from, attachment: r.attachment, t: new Date(r.sentAt).getTime() })) }))
  const users = (await payload.find({ collection: 'users', where: { active: { equals: true } }, overrideAccess: true, depth: 0, limit: 200 })).docs
  const participants = reviewParticipants(users, String(order.customer))
  return { participants, threads, expiresAt: claims.expires, version: Number(round.version), remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0), assets }
}
const commentKey = (value: unknown) => [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)
const shapeSchema = z.object({ tool: z.enum(['arrow', 'pen', 'text', 'highlight', 'rect']), color: z.string(), stroke: z.number(), points: z.array(z.object({ x: z.number().finite().min(0).max(100), y: z.number().finite().min(0).max(100) })).min(1).max(500), label: z.string().max(200).optional() })
const proofSchema = z.object({ shape: shapeSchema.optional(), pageUrl: z.string().max(2048).optional(), preset: z.enum(['desktop', 'tablet', 'mobile']), viewportWidth: z.number(), scrollY: z.number().finite().min(0).max(1000000), attachment: z.string().max(1400000).optional(), fullPage: z.boolean().optional(), imageHeight: z.number().finite().min(1).max(200000).optional() })
const annotation = z.object({ kind: z.enum(['pin', 'region', 'timecode']).optional(), region: z.object({ width: z.number(), height: z.number() }).optional(), proof: proofSchema.optional(), assetId: z.string().min(1).max(300), text: z.string().trim().min(1).max(1200), x: z.number().finite().min(0).max(100), y: z.number().finite().min(0).max(100), timeSec: z.number().finite().min(0).optional(), endSec: z.number().finite().min(0).optional(), page: z.number().int().min(1).max(10000).optional() })
export async function decidePublicReview(input: unknown) {
  const data = z.object({ token: z.string().max(2048), name: z.string().trim().min(1).max(100), decision: z.enum(['approved', 'changes_requested']), note: z.string().trim().max(1200).default(''), annotations: z.array(annotation).max(20).default([]) }).parse(input)
  const { payload, round, order, claims, replay } = await publicContext(data.token, data.decision === 'approved')
  if (replay) return { ok: true }
  const assets = await Promise.all(data.annotations.map(async a => {
    const asset = await payload.findByID({ collection: 'order-assets', id: a.assetId, overrideAccess: true, depth: 0 })
    if (String(asset.order) !== String(order.id) || asset.version !== round.version || asset.kind !== 'preview' || !['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf'].includes(asset.mimeType)) throw new Error('Tệp không thuộc bản nháp đang duyệt.')
    validateReviewTimecode({ ...a, kind: a.timeSec === undefined ? a.kind ?? 'pin' : 'timecode' }, asset, String(order.id), round.version)
    validateProofAnnotation({ ...a, kind: a.timeSec === undefined ? a.kind ?? 'pin' : 'timecode', region: { ...a.region, proof: a.proof } }, asset, String(order.id), round.version)
    if (asset.mimeType === 'video/mp4' && a.timeSec === undefined) throw new Error('Góp ý video cần có mốc thời gian.')
    return asset
  }))
  // The existing transaction writes this note into the order journal atomically with the decision.
  const note = [`${data.name} · qua link duyệt`, data.note, ...data.annotations.map((a, i) => `${assets[i].label} · ${a.timeSec === undefined ? `vị trí ${a.x}%,${a.y}%` : `${a.timeSec}s${a.endSec === undefined ? '' : `–${a.endSec}s`} (${a.x}%,${a.y}%)`}${a.page ? ` · trang ${a.page}` : ''}: ${a.text}`)].filter(Boolean).join('\n')
  planReviewDecision({ round: round as ReviewRound, decision: data.decision, note, actor: { isCustomerOwner: true, canApproveQC: false }, remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0) })
  // Recheck expiration after reading assets; expected-round CAS also fences revocation/replacement.
  verifyReviewLink(data.token)
  for (const [index, a] of data.annotations.entries()) {
    const text = `${data.name}: ${a.text}`
    const existing = await payload.find({ collection: 'review-comments', where: { and: [{ order: { equals: order.id } }, { round: { equals: round.id } }, { assetId: { equals: a.assetId } }, { text: { equals: text } }, { x: { equals: a.x } }, { y: { equals: a.y } }] }, overrideAccess: true, depth: 0, limit: 500 })
    const kind = a.timeSec === undefined ? a.kind ?? 'pin' : 'timecode'
    if (existing.docs.some(c => String(c.round) === String(round.id) && c.assetId === a.assetId && c.text === text && c.kind === kind && c.timeSec === a.timeSec && c.endSec === a.endSec && (c.page ?? undefined) === a.page && JSON.stringify(c.region ?? null) === JSON.stringify(a.proof ? { ...a.region, proof: a.proof } : a.region ?? null))) continue
    await payload.create({ collection: 'review-comments', overrideAccess: true, context: { trustedReviewRound: true }, data: { order: order.id, customer: order.customer, version: round.version, round: round.id, assetId: a.assetId, assetKey: '0', assetLabel: assets[index].label, viewport: a.proof?.preset ?? 'desktop', kind, x: a.x, y: a.y, timeSec: a.timeSec, endSec: a.endSec, ...(a.page ? { page: a.page } : {}), region: a.proof ? { ...a.region, proof: a.proof } : a.region, text, status: 'open', authorRole: 'client' } })
  }
  const approval = data.decision === 'approved'
    ? { customerName: data.name, approver: { source: 'review_link' as const, nonce: claims.nonce }, decision: data.decision, note: data.note }
    : undefined
  const decided = await commitReviewDecision(payload, order, round, { actor: order.customer, decision: data.decision, note, approval, recheck: () => verifyReviewLink(data.token) })
  if (approval && !isGuestApprovalReplay(decided, claims.nonce)) throw new Error('Vòng duyệt đã được duyệt.')
  if (approval) syncWorkflowAfterDecision(String(order.id))
  return { ok: true }
}

export async function updatePublicReviewThread(input: unknown) {
  const data = z.object({ token: z.string().max(2048), name: z.string().trim().min(1).max(100), id: z.number().int(), text: z.string().trim().min(1).max(1200).optional(), status: z.enum(['open', 'resolved']).optional(), attachmentId: z.string().min(1).max(300).optional(), mentions: z.array(z.string().max(300)).max(10).optional() }).parse(input)
  if ((data.text === undefined) === (data.status === undefined)) throw new Error('Chọn một thao tác trao đổi.')
  const { payload, order, round } = await publicContext(data.token)
  const found = await payload.find({ collection: 'review-comments', where: { and: [{ order: { equals: order.id } }, { round: { equals: round.id } }] }, overrideAccess: true, depth: 0, limit: 500 })
  const comment = found.docs.find(c => commentKey(c.id) === data.id && String(c.order) === String(order.id) && String(c.round) === String(round.id) && c.version === round.version)
  if (!comment) throw new Error('Không tìm thấy ghi chú trong vòng duyệt này.')
  if (data.status && !canChangeClientThread(comment.status, data.status)) throw new Error('Trạng thái ghi chú không hợp lệ.')
  const attachment = await checkedReviewAttachment(payload, String(order.id), data.attachmentId)
  const users = data.mentions?.length ? (await payload.find({ collection: 'users', where: { active: { equals: true } }, overrideAccess: true, depth: 0, limit: 200 })).docs : []
  const mentions = checkedReviewMentions(data.mentions, reviewParticipants(users, String(order.customer)))
  verifyReviewLink(data.token)
  await payload.update({ collection: 'review-comments', id: comment.id, overrideAccess: true, data: data.text ? { replies: [...(comment.replies ?? []), { from: 'client', text: `${data.name}: ${data.text}`, sentAt: new Date().toISOString(), ...(mentions.length ? { mentions } : {}), ...(attachment ? { attachment } : {}) }] } : { status: data.status } })
  return { ok: true }
}

export async function uploadPublicReviewReplyMedia(token: string, file: File) {
  const { payload, order } = await publicContext(token)
  return storeReviewAttachment(payload, order, file)
}
export async function getPublicReviewReplyMediaUrl(token: string, thread: number, id: string) {
  const { payload, order, round } = await publicContext(token)
  const comments = (await payload.find({ collection: 'review-comments', where: { round: { equals: round.id } }, overrideAccess: true, depth: 0, limit: 500 })).docs
  const comment = comments.find(c => commentKey(c.id) === thread && String(c.order) === String(order.id) && String(c.round) === String(round.id) && c.version === round.version)
  if (!comment) throw new Error('Không tìm thấy ghi chú.')
  return reviewAttachmentUrl(payload, String(order.id), comment.replies ?? [], id)
}

export async function markPublicReviewThreadRead(token: string, thread: number, displayed: number) {
  return saveReviewRead(async () => {
    // Revalidate the capability on every CAS retry, including replacement and expiry.
    const { payload, order, round, claims } = await publicContext(token)
    const found = await payload.find({ collection: 'review-comments', where: { round: { equals: round.id } }, overrideAccess: true, depth: 0, limit: 500 })
    const comment = found.docs.find(c => commentKey(c.id) === thread && String(c.order) === String(order.id) && String(c.round) === String(round.id) && c.version === round.version)
    return { comment, reader: `link:${claims.nonce}` }
  }, displayed)
}
