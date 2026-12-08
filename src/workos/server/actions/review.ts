import { checkedReviewAttachment, reviewAttachmentUrl, storeReviewAttachment } from '../collections/review-attachment-service'
import { checkedReviewMentions, reviewParticipants } from '../collections/review-mention-policy'


import { validateProofAnnotation } from '../collections/proof-annotation-policy'
import { canChangeClientThread, type ProofContext } from '@/workos/lib/proof-annotation'
import { validateReviewTimecode } from '../collections/review-timecode'
import type { File } from '@/workos/server/payload-lite'
import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'

type ReviewAnnotationInput = {
  proof?: ProofContext
  id: number
  x: number
  y: number
  text: string
  kind?: 'pin' | 'region' | 'timecode'
  timeSec?: number
  endSec?: number
  page?: number
  assetId?: string
  region?: { width: number; height: number }
  asset?: number
  assetLabel?: string
  viewport?: 'desktop' | 'tablet' | 'mobile'
}

type ReviewBatchInput = {
  order: {
    code: string
    serviceCode: string
    brand: string
    brief: string
    total: number
    includedRevisions: number
    dueAt: string
    version: number
  }
  annotations: ReviewAnnotationInput[]
  note?: string
  capture?: string
  captureAsset?: number
  captureViewport?: 'desktop' | 'tablet' | 'mobile'
}

const finitePercent = (value: number) => Number.isFinite(value) && value >= 0 && value <= 100
const numericID = (value: unknown) => [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)

export async function persistReviewBatch(input: ReviewBatchInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await appAuth.currentUser() as User | null
  if (!current || current.collection !== 'users' || current.role !== 'customer' || current.active === false) return { ok: false, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }
  if (!input.order.code || input.annotations.length > 30) return { ok: false, error: 'Dữ liệu review không hợp lệ.' }
  const annotations = input.annotations.filter((a) => a.text.trim() && a.text.length <= 1200 && finitePercent(a.x) && finitePercent(a.y))
  const note = input.note?.trim().slice(0, 3000) ?? ''
  if (note) annotations.push({ id: Date.now(), x: 0, y: 0, text: note, assetLabel: 'Ghi chú chung' })
  if (!annotations.length) return { ok: false, error: 'Cần ít nhất một comment hợp lệ.' }

  const payload = await getPayloadClient()
  const orders = await payload.find({
    collection: 'orders',
    where: { code: { equals: input.order.code } },
    limit: 1,
    depth: 0,
    user: current,
    overrideAccess: false,
  })
  const order = orders.docs[0]
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  const { listReviewRounds, decideReviewRound } = await import('./reviewRounds')
  const rounds = await listReviewRounds(input.order.code)
  const round = rounds.find(r => r.version === order.version && r.stage === 'client')
  if (!round || input.order.version !== order.version) return { ok: false, error: 'Chờ Studio mở vòng khách cho phiên bản này.' }
  if (round.status !== 'pending') {
    try { await decideReviewRound({ code: input.order.code, roundId: round.id, decision: 'changes_requested' }); return { ok: true } }
    catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không lưu được quyết định.' } }
  }
  const remaining = order.includedRevisions + order.extraRevisions - order.usedRevisions
  if (order.jobState !== 'client_review' || remaining <= 0) return { ok: false, error: remaining <= 0 ? 'Đơn đã hết lượt sửa.' : 'Đơn không ở trạng thái nhận góp ý.' }

  // Validate every timecode before uploading captures or writing any comments.
  try {
    for (const annotation of annotations) {
      const asset = annotation.assetId
        ? await payload.findByID({ collection: 'order-assets', id: annotation.assetId, overrideAccess: true, depth: 0 }) : undefined
      validateReviewTimecode(annotation, asset, String(order.id), order.version)
      validateProofAnnotation({ ...annotation, region: { ...annotation.region, proof: annotation.proof } }, asset, String(order.id), order.version)
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Video không hợp lệ.' }
  }

  let captureID: string | undefined
  const match = input.capture?.match(/^data:image\/(jpeg|png);base64,(.+)$/)
  if (match) {
    const data = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0))
    if (data.byteLength <= 1_500_000) {
      const extension = match[1] === 'png' ? 'png' : 'jpg'
      const file: File = { data, mimetype: `image/${match[1]}`, name: `${order.code}-v${order.version}.${extension}`, size: data.byteLength }
      const media = await payload.create({
        collection: 'review-media',
        data: { alt: `Capture ${order.code} v${order.version}`, customer: current.id, order: order.id },
        file,
        user: current,
        overrideAccess: false,
      })
      captureID = media.id
    }
  }

  for (const annotation of annotations) {
    const duplicate = await payload.find({
      collection: 'review-comments',
      where: {
        and: [
          { order: { equals: order.id } },
          { version: { equals: Math.max(1, order.version) } },
          { text: { equals: annotation.text.trim() } },
          { x: { equals: annotation.x } },
          { y: { equals: annotation.y } },
          { round: { equals: round.id } },
          { kind: { equals: annotation.kind ?? 'pin' } },
          { assetKey: { equals: String(annotation.asset ?? 0) } },
          { viewport: { equals: annotation.viewport ?? 'desktop' } },
          ...(annotation.kind === 'timecode' ? [
            { assetId: { equals: annotation.assetId } },
            { timeSec: { equals: annotation.timeSec } },
            { endSec: { equals: annotation.endSec ?? null } },
          ] : []),
        ],
      },
      limit: 1,
      depth: 0,
      user: current,
      overrideAccess: false,
    })
    if (duplicate.docs.some(c => c.assetId === annotation.assetId && (c.page ?? undefined) === (annotation.page ?? undefined) && JSON.stringify(c.region?.proof ?? null) === JSON.stringify(annotation.proof ?? null) && (annotation.kind !== 'region' || (c.region?.width === annotation.region?.width && c.region?.height === annotation.region?.height)))) continue
    await payload.create({
      collection: 'review-comments',
      data: {
        order: order.id,
        customer: current.id,
        version: Math.max(1, order.version),
        round: round.id,
        assetKey: String(annotation.asset ?? 0),
        assetLabel: annotation.assetLabel ?? 'Bản nháp',
        viewport: annotation.viewport ?? 'desktop',
        kind: annotation.kind ?? 'pin',
        assetId: annotation.assetId,
        timeSec: annotation.timeSec,
        endSec: annotation.endSec,
        ...(annotation.page ? { page: annotation.page } : {}),
        x: annotation.x,
        y: annotation.y,
        region: annotation.proof ? { ...annotation.region, proof: annotation.proof } : annotation.region,
        text: annotation.text.trim(),
        status: 'open',
        authorRole: 'client',
        capture: captureID,
      },
      context: { trustedReviewRound: true },
      user: current,
      overrideAccess: false,
    })
  }
  try { await decideReviewRound({ code: input.order.code, roundId: round.id, decision: 'changes_requested', note }) }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không lưu được quyết định.' } }
  return { ok: true }
}

type PayloadClient = Awaited<ReturnType<typeof getPayloadClient>>
const managedComment = async (code: string, commentKey: number, current: User, client?: PayloadClient) => {
  const payload = client ?? await getPayloadClient()
  const orders = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user: current,
    overrideAccess: false,
  })
  const order = orders.docs[0]
  if (!order) return { payload, order: undefined, comment: undefined }
  const comments = await payload.find({
    collection: 'review-comments',
    where: { order: { equals: order.id } },
    limit: 500,
    depth: 0,
    user: current,
    overrideAccess: false,
  })
  return { payload, order, comment: comments.docs.find((item) => String(item.order) === String(order.id) && numericID(item.id) === commentKey) }
}

const participantsFor = async (payload: PayloadClient, customer: unknown) => {
  const users = await payload.find({ collection: 'users', where: { active: { equals: true } }, limit: 200, depth: 0, overrideAccess: true })
  return reviewParticipants(users.docs, String(customer))
}
const settled = <T,>(work: Promise<T>, fallback: string) => work.then(value => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error: error instanceof Error ? error.message : fallback }))

export async function replyManagedReview(
  code: string,
  commentKey: number,
  text: string,
  mentions?: string[],
  attachmentId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Validate the text before any lookup, then load the session and the Payload client together.
  const normalized = text.trim()
  if (normalized.length < 1 || normalized.length > 1200) return { ok: false, error: 'Nội dung trả lời không hợp lệ.' }
  const [current, client] = await Promise.all([appAuth.currentUser() as Promise<User | null>, getPayloadClient()])
  if (!current || current.collection !== 'users' || current.active === false) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const customer = current.role === 'customer'
  if (!customer && !hasStaffPermission(current, 'work.manage')) return { ok: false, error: 'Bạn không có quyền trả lời review.' }
  const { payload, order, comment } = await managedComment(code, commentKey, current, client)
  if (!comment || !order) return { ok: false, error: 'Không tìm thấy comment.' }
  // The attachment check and the participant list are independent; the participants are only read when someone is mentioned.
  const [attached, people] = await Promise.all([
    settled(checkedReviewAttachment(payload, String(comment.order), attachmentId), 'Tệp không hợp lệ.'),
    mentions?.length ? settled(participantsFor(payload, order.customer), 'Người được nhắc không hợp lệ.') : Promise.resolve({ ok: true as const, value: [] as { id: string; name: string }[] }),
  ])
  if (!attached.ok) return { ok: false, error: attached.error }
  if (!people.ok) return { ok: false, error: people.error }
  const attachment = attached.value
  let checked: string[]
  try { checked = checkedReviewMentions(mentions, people.value) } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Người được nhắc không hợp lệ.' } }
  await payload.update({
    collection: 'review-comments',
    id: comment.id,
    data: {
      replies: [
        ...(comment.replies ?? []),
        { from: customer ? 'client' : 'owner', text: normalized, sentAt: new Date().toISOString(), ...(checked.length ? { mentions: checked } : {}), ...(attachment ? { attachment } : {}) },
      ],
    },
    context: customer ? { trustedReviewReply: true } : undefined,
    depth: 0,
    user: current,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function setManagedReviewStatus(
  code: string,
  commentKey: number,
  status: 'open' | 'in_progress' | 'fixed' | 'confirming' | 'resolved',
): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await appAuth.currentUser() as User | null
  if (!current || current.collection !== 'users' || current.active === false) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const customer = current.role === 'customer'
  if (!customer && !hasStaffPermission(current, 'work.manage')) return { ok: false, error: 'Bạn không có quyền cập nhật review.' }
  const { payload, comment } = await managedComment(code, commentKey, current)
  if (!comment) return { ok: false, error: 'Không tìm thấy comment.' }
  if (customer && !canChangeClientThread(comment.status, status)) {
    return { ok: false, error: 'Trạng thái review không hợp lệ.' }
  }
  await payload.update({
    collection: 'review-comments',
    id: comment.id,
    data: { status },
    context: customer ? { trustedCustomerReviewStatus: true } : undefined,
    depth: 0,
    user: current,
    overrideAccess: false,
  })
  return { ok: true }
}

/** Return display names only after authorizing the order through existing collection access. */
export async function listReviewParticipants(code: string): Promise<{ id: string; name: string }[]> {
  const current = await appAuth.currentUser() as User | null
  if (!current || current.collection !== 'users' || current.active === false) return []
  const payload = await getPayloadClient()
  const orders = await payload.find({ collection: 'orders', where: { code: { equals: code } }, limit: 1, depth: 0, user: current, overrideAccess: false })
  if (!orders.docs[0]) return []
  return participantsFor(payload, orders.docs[0].customer)
}

export { sendReviewToAgent, listReviewAgentReplies, approveReviewAgentReply, listReviewAgents } from './reviewAgent'

export { listReviewUnread, markReviewThreadRead } from './reviewRead'

export async function uploadReviewReplyMedia(code: string, file: File) {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false || (user.role !== 'customer' && !hasStaffPermission(user, 'work.manage'))) throw new Error('Bạn không có quyền tải tệp review.')
  const payload = await getPayloadClient()
  const order = (await payload.find({ collection: 'orders', where: { code: { equals: code } }, user, overrideAccess: false, depth: 0, limit: 1 })).docs[0]
  if (!order || (user.role === 'customer' && String(order.customer) !== String(user.id))) throw new Error('Không tìm thấy đơn hàng.')
  return storeReviewAttachment(payload, order, file, user)
}
export async function getReviewReplyMediaUrl(code: string, thread: number, id: string) {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false) throw new Error('Phiên đăng nhập đã hết hạn.')
  const { payload, comment } = await managedComment(code, thread, user)
  if (!comment) throw new Error('Không tìm thấy ghi chú.')
  return reviewAttachmentUrl(payload, String(comment.order), comment.replies ?? [], id)
}
