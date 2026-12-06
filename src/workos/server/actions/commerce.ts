import { chatQuoteId } from '../collections/chat-send'
import { smePackage } from '@/workos/lib/sme-packages'


import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'

type QuoteInput = {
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

const currentCustomer = async () => {
  const user = await appAuth.currentUser() as User | null
  return user?.collection === 'users' && user.role === 'customer' ? user : null
}

export async function persistQuote(input: QuoteInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  if (!input.code || !input.brand.trim() || input.brand.length > 160 || (!input.brief.trim() && !input.briefAnswers) || input.brief.length > 4000) {
    return { ok: false, error: 'Thông tin báo giá không hợp lệ.' }
  }
  const payload = await getPayloadClient()
  const existing = await payload.find({
    collection: 'quotes',
    where: { code: { equals: input.code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  if (existing.docs[0]) return { ok: true }
  const services = await payload.find({
    collection: 'services',
    where: { code: { equals: input.serviceCode }, active: { equals: true } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
  })
  const service = services.docs[0]
  if (!service) return { ok: false, error: 'Dịch vụ không còn hoạt động.' }
  await payload.create({
    collection: 'quotes',
    data: {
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
    },
    context: { trustedQuoteCode: input.code },
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function rejectManagedQuote(code: string, reason: string): Promise<{ ok: boolean; error?: string }> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'quotes',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const quote = result.docs[0]
  if (!quote) return { ok: false, error: 'Không tìm thấy báo giá.' }
  await payload.update({
    collection: 'quotes',
    id: quote.id,
    data: { status: 'rejected', rejectionReason: reason.trim().slice(0, 1000) },
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function requoteManagedQuote(code: string): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'quotes',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const previous = result.docs[0]
  if (!previous || previous.status !== 'expired') return { ok: false, error: 'Chỉ báo giá hết hạn mới có thể tạo lại.' }
  const nextCode = `BG-${Date.now().toString(36).toUpperCase()}`
  const quote = await payload.create({
    collection: 'quotes',
    data: {
      code: nextCode,
      customer: user.id,
      service: typeof previous.service === 'object' ? previous.service.id : previous.service,
      brand: previous.brand,
      brandKit: previous.brandKit,
      brief: previous.brief,
      briefAnswers: previous.briefAnswers,
      briefFormVersion: previous.briefFormVersion,
      options: (previous.options ?? []).map((option) => ({ code: option.code, label: '', price: 0 })),
      rush: previous.rush,
      subtotal: 0,
      total: 0,
      depositAmount: 0,
      includedRevisions: 0,
      status: 'sent',
      expiresAt: new Date().toISOString(),
    },
    context: { trustedQuoteCode: nextCode, trustedRequoteFrom: previous.id },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true, code: quote.code }
}

export async function cancelManagedOrder(code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users') return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const customer = user.role === 'customer'
  if (!customer && !hasStaffPermission(user, 'work.cancel')) return { ok: false, error: 'Bạn không có quyền hủy việc.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const order = result.docs[0]
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status === 'completed' || order.status === 'canceled') return { ok: false, error: 'Đơn đã kết thúc.' }
  if (customer && (order.status !== 'awaiting_deposit' || order.paid > 0)) return { ok: false, error: 'Đơn này không thể tự hủy.' }
  if (!customer && order.paid > 0) return { ok: false, error: 'Đơn đã thu tiền; cần hoàn tiền trước khi hủy.' }
  await payload.update({
    collection: 'orders',
    id: order.id,
    data: { status: 'canceled', jobState: 'canceled' },
    context: { trustedOrderCancellation: true },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function acceptManagedQuote(code: string): Promise<{ ok: true; orderCode: string; paymentId?: string } | { ok: false; error: string }> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'quotes',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const quote = result.docs[0]
  if (!quote || quote.status === 'rejected' || quote.status === 'expired') return { ok: false, error: 'Báo giá không còn hiệu lực.' }
  const linked = await payload.find({
    collection: 'orders',
    where: { quote: { equals: quote.id } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  let order = linked.docs[0]
  if (!order) {
    const serviceID = typeof quote.service === 'object' ? quote.service.id : quote.service
    const service = await payload.findByID({ collection: 'services', id: serviceID, depth: 0, overrideAccess: false })
    if (smePackage(service.code) && !service.active) return { ok: false, error: 'Gói dịch vụ đã tắt.' }
    const orderCode = `AIS-${Date.now().toString(36).toUpperCase()}`
    order = await payload.create({
      collection: 'orders',
      data: {
        code: orderCode,
        customer: user.id,
        quote: quote.id,
        service: service.id,
        brand: quote.brand,
        brief: quote.brief,
        status: 'awaiting_deposit',
        jobState: 'queued',
        total: quote.total,
        paid: 0,
        version: 0,
        includedRevisions: quote.includedRevisions,
        usedRevisions: 0,
        extraRevisions: 0,
        dueAt: new Date(Date.now() + (quote.rush ? 1 : service.slaDays) * 24 * 3600_000).toISOString(),
      },
      context: { trustedOrderCode: orderCode },
      user,
      overrideAccess: false,
    })
  }
  if (order.status !== 'awaiting_deposit' || order.paid >= quote.depositAmount) return { ok: true, orderCode: order.code }
  if (quote.status === 'sent') {
    await payload.update({
      collection: 'quotes',
      id: quote.id,
      data: { status: 'accepted', order: order.id },
      user,
      overrideAccess: false,
    })
  }
  const pending = await payload.find({
    collection: 'payments',
    where: { and: [{ order: { equals: order.id } }, { kind: { equals: 'deposit' } }, { status: { equals: 'pending' } }] },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  let payment = pending.docs[0]
  if (!payment) {
    payment = await payload.create({
      collection: 'payments',
      data: {
        reference: 'pending',
        customer: user.id,
        order: order.id,
        quote: quote.id,
        kind: 'deposit',
        method: 'qr',
        amount: quote.depositAmount,
        status: 'pending',
        expiresAt: new Date().toISOString(),
      },
      user,
      overrideAccess: false,
    })
  }
  return { ok: true, orderCode: order.code, paymentId: payment ? String(payment.id) : undefined }
}

export async function persistStaffQuote(input: QuoteInput & { customerID: string }): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || !hasStaffPermission(user, 'work.manage') || !hasStaffPermission(user, 'conversations.manage')) {
    return { ok: false, error: 'Bạn không có quyền gửi báo giá.' }
  }
  if (!input.code || !input.customerID || !input.brand.trim() || (!input.brief.trim() && !input.briefAnswers) || input.brief.length > 4000) {
    return { ok: false, error: 'Thông tin báo giá không hợp lệ.' }
  }
  const payload = await getPayloadClient()
  const [customer, services, conversations] = await Promise.all([
    payload.findByID({ collection: 'users', id: input.customerID, depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'services', where: { code: { equals: input.serviceCode }, active: { equals: true } }, limit: 1, depth: 0, overrideAccess: false }),
    payload.find({ collection: 'conversations', where: { customer: { equals: input.customerID } }, limit: 1, depth: 0, user, overrideAccess: false }),
  ])
  if (customer.role !== 'customer') return { ok: false, error: 'Tài khoản nhận báo giá không hợp lệ.' }
  const service = services.docs[0]
  const conversation = conversations.docs[0]
  if (!service || !conversation) return { ok: false, error: 'Không tìm thấy dịch vụ hoặc cuộc trò chuyện.' }
  const requested = new Set(input.options)
  const options = (service.options ?? []).filter((option) => requested.has(option.code))
  const subtotal = service.basePrice + options.reduce((sum, option) => sum + option.price, 0)
  const total = subtotal + (input.rush ? service.rushSurcharge : 0)
  const settings = await payload.findGlobal({ slug: 'studio-settings', depth: 0, user, overrideAccess: false })
  const quote = await payload.create({
    collection: 'quotes',
    data: {
      code: input.code,
      customer: customer.id,
      service: service.id,
      brand: input.brand.trim(),
      brandKit: input.brandKit,
      brief: input.brief.trim() || 'Brief theo dịch vụ',
      briefAnswers: input.briefAnswers,
      briefFormVersion: input.briefFormVersion,
      options,
      rush: input.rush,
      subtotal,
      total,
      depositAmount: total < settings.smallOrder ? total : Math.round(total * settings.depositPct / 100),
      includedRevisions: service.includedRevisions,
      status: 'sent',
      expiresAt: new Date(Date.now() + settings.quoteTtlH * 3600_000).toISOString(),
    },
    depth: 0,
    user,
    overrideAccess: false,
  })
  await payload.create({
    collection: 'messages',
    data: {
      conversation: conversation.id,
      customer: customer.id,
      sender: 'owner',
      text: 'Studio gửi bạn báo giá theo trao đổi nhé:',
      quote: quote.id,
    },
    context: { trustedSender: 'owner' },
    depth: 0,
    user,
    overrideAccess: false,
  })
  await payload.update({
    collection: 'conversations',
    id: conversation.id,
    data: { takeover: true, lastMessageAt: new Date().toISOString() },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true, code: quote.code }
}

export async function askManagedOrderInput(
  code: string,
  question: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || !hasStaffPermission(user, 'work.manage')) {
    return { ok: false, error: 'Bạn không có quyền gửi câu hỏi cho đơn hàng.' }
  }
  const q = question.trim().slice(0, 1500)
  if (q.length < 3) return { ok: false, error: 'Nội dung câu hỏi quá ngắn.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = result.docs[0]
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status === 'completed' || order.status === 'canceled') {
    return { ok: false, error: 'Đơn đã kết thúc.' }
  }
  const nowMs = Date.now()
  const prevEvents = Array.isArray((order as any).events) ? (order as any).events : []
  await payload.update({
    collection: 'orders',
    id: order.id,
    data: {
      jobState: 'input_required',
      inputRequest: { q, t: nowMs },
      events: [
        ...prevEvents,
        { id: crypto.randomUUID(), t: nowMs, actor: 'owner', text: `Cần thêm thông tin từ khách: ${q}` },
      ],
    } as never,
    depth: 0,
    overrideAccess: true,
  })
  return { ok: true }
}

export async function answerManagedOrderInput(
  code: string,
  answer: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  }
  const ans = answer.trim().slice(0, 2000)
  if (ans.length < 2) return { ok: false, error: 'Vui lòng nhập câu trả lời.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const order = result.docs[0]
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  const isOwnerCustomer = user.role === 'customer' && String(typeof order.customer === 'object' ? order.customer.id : order.customer) === String(user.id)
  const isPermittedStaff = user.role !== 'customer' && hasStaffPermission(user, 'work.manage')
  if (!isOwnerCustomer && !isPermittedStaff) {
    return { ok: false, error: 'Bạn không có quyền cập nhật đơn hàng này.' }
  }
  if (order.jobState !== 'input_required') {
    return { ok: false, error: 'Đơn hàng hiện không chờ bổ sung thông tin.' }
  }
  const nowMs = Date.now()
  const prevInput = ((order as any).inputRequest ?? { q: '', t: nowMs }) as { q: string; t: number }
  const prevEvents = Array.isArray((order as any).events) ? (order as any).events : []
  const nextBrief = `${order.brief}\n[Bổ sung thông tin]: ${ans}`.trim().slice(0, 8000)
  await payload.update({
    collection: 'orders',
    id: order.id,
    data: {
      brief: nextBrief,
      jobState: 'running',
      inputRequest: { ...prevInput, a: ans },
      events: [
        ...prevEvents,
        {
          id: crypto.randomUUID(),
          t: nowMs,
          actor: isOwnerCustomer ? 'client' : 'owner',
          text: `Đã trả lời bổ sung: ${ans.slice(0, 120)}`,
        },
      ],
    } as never,
    depth: 0,
    overrideAccess: true,
  })
  return { ok: true }
}

/** Studio hủy một báo giá đang chờ (chưa có đơn). Không xóa dữ liệu: chuyển sang "Đã từ chối" kèm lý do. */
export async function cancelStaffQuote(code: string, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.role === 'customer' || !hasStaffPermission(user, 'work.manage')) return { ok: false, error: 'Bạn không có quyền hủy báo giá.' }
  const why = String(reason ?? '').trim()
  if (why.length < 3 || why.length > 500) return { ok: false, error: 'Nhập lý do hủy (3–500 ký tự).' }
  const payload = await getPayloadClient()
  const quote = (await payload.find({ collection: 'quotes', where: { code: { equals: code } }, limit: 1, depth: 0, user, overrideAccess: false })).docs[0]
  if (!quote) return { ok: false, error: 'Không tìm thấy báo giá.' }
  if (quote.status !== 'sent' || quote.order) return { ok: false, error: 'Chỉ hủy được báo giá đang chờ và chưa tạo đơn.' }
  await payload.update({ collection: 'quotes', id: quote.id, data: { status: 'rejected', rejectionReason: `Studio hủy: ${why}` }, depth: 0, user, overrideAccess: false })
  return { ok: true }
}
