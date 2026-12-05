import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { getBackendAdmin } from '../local-backend.server'
import { assertReviewLinkState, signReviewLink, verifyReviewLink } from '../collections/review-link-policy'
import { planReviewDecision, type ReviewRound } from '../collections/review-round-policy'
import { validateReviewTimecode } from '../collections/review-timecode'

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
async function publicContext(token: string) {
  const claims = verifyReviewLink(token)
  const payload = await getPayloadClient()
  let round
  try { round = await payload.findByID({ collection: 'review-rounds', id: claims.round, overrideAccess: true, depth: 0 }) }
  catch { throw new Error('Link duyệt không còn khả dụng.') }
  assertReviewLinkState(claims, round.reviewLink)
  if (String(round.order) !== claims.order || round.stage !== 'client') throw new Error('Link duyệt không hợp lệ.')
  if (round.status !== 'pending') throw new Error(round.status === 'changes_requested' ? 'Vòng duyệt đã gửi yêu cầu sửa.' : 'Vòng duyệt đã được duyệt.')
  const order = await payload.findByID({ collection: 'orders', id: claims.order, overrideAccess: true, depth: 0 })
  if (String(order.id) !== claims.order || round.version !== order.version || order.status !== 'active' || order.jobState !== 'client_review') throw new Error('Vòng duyệt không còn nhận phản hồi.')
  return { payload, round, order, claims }
}
export async function getPublicReview(token: string) {
  const { payload, round, order, claims } = await publicContext(token)
  const found = await payload.find({ collection: 'order-assets', where: { and: [{ order: { equals: order.id } }, { version: { equals: round.version } }, { kind: { equals: 'preview' } }] }, overrideAccess: true, depth: 0, limit: 0 })
  const assets = await Promise.all(found.docs.filter(a => String(a.order) === String(order.id) && a.version === round.version && a.kind === 'preview' && a.storagePath && ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf'].includes(a.mimeType)).map(async a => ({ id: String(a.id), label: String(a.label), mimeType: String(a.mimeType), durationSec: a.durationSec as number | undefined, url: await payload.signedUrl(a.storagePath, 300) })))
  return { expiresAt: claims.expires, version: Number(round.version), remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0), assets }
}
const annotation = z.object({ assetId: z.string().min(1).max(300), text: z.string().trim().min(1).max(1200), x: z.number().finite().min(0).max(100), y: z.number().finite().min(0).max(100), timeSec: z.number().finite().min(0).optional(), endSec: z.number().finite().min(0).optional(), page: z.number().int().min(1).max(10000).optional() })
export async function decidePublicReview(input: unknown) {
  const data = z.object({ token: z.string().max(2048), name: z.string().trim().min(1).max(100), decision: z.enum(['approved', 'changes_requested']), note: z.string().trim().max(1200).default(''), annotations: z.array(annotation).max(20).default([]) }).parse(input)
  const { payload, round, order } = await publicContext(data.token)
  const assets = await Promise.all(data.annotations.map(async a => {
    const asset = await payload.findByID({ collection: 'order-assets', id: a.assetId, overrideAccess: true, depth: 0 })
    if (String(asset.order) !== String(order.id) || asset.version !== round.version || asset.kind !== 'preview' || !['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'application/pdf'].includes(asset.mimeType)) throw new Error('Tệp không thuộc bản nháp đang duyệt.')
    validateReviewTimecode({ ...a, kind: a.timeSec === undefined ? 'pin' : 'timecode' }, asset, String(order.id), round.version)
    if (asset.mimeType === 'video/mp4' && a.timeSec === undefined) throw new Error('Góp ý video cần có mốc thời gian.')
    return asset
  }))
  // The existing transaction writes this note into the order journal atomically with the decision.
  const note = [`${data.name} · qua link duyệt`, data.note, ...data.annotations.map((a, i) => `${assets[i].label} · ${a.timeSec === undefined ? `vị trí ${a.x}%,${a.y}%` : `${a.timeSec}s${a.endSec === undefined ? '' : `–${a.endSec}s`} (${a.x}%,${a.y}%)`}${a.page ? ` · trang ${a.page}` : ''}: ${a.text}`)].filter(Boolean).join('\n')
  planReviewDecision({ round: round as ReviewRound, decision: data.decision, note, actor: { isCustomerOwner: true, canApproveQC: false }, remainingRevisions: Number(order.includedRevisions ?? 0) + Number(order.extraRevisions ?? 0) - Number(order.usedRevisions ?? 0) })
  // Recheck expiration after reading assets; expected-round CAS also fences revocation/replacement.
  verifyReviewLink(data.token)
  const db = await getBackendAdmin()
  const { error } = await db.rpc('workos_decide_review_round', { p_round: round.id, p_expected: round, p_actor: order.customer, p_decision: data.decision, p_note: note })
  if (error) throw new Error(error.message)
  return { ok: true }
}
