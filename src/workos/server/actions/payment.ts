

import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { fulfillDigitalPurchase } from '@/workos/lib/resource-commerce'

type PaymentResult = { ok: true; paymentId?: string } | { ok: false; error: string }

const currentCustomer = async () => {
  const user = await appAuth.currentUser() as User | null
  return user?.collection === 'users' && user.role === 'customer' && user.active !== false ? user : null
}

const ownedOrder = async (code: string, user: User) => {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { payload, order: result.docs[0] }
}

const createIntent = async (
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  user: User,
  order: { id: string; code: string },
  kind: 'final' | 'revision',
  amount: number,
) => {
  const payment = await payload.create({
    collection: 'payments',
    data: {
      reference: 'pending',
      customer: user.id,
      order: order.id,
      kind,
      method: 'qr',
      amount,
      status: 'pending',
      expiresAt: new Date().toISOString(),
    },
    context: { trustedPaymentIntent: { kind, amount } },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return String(payment.id)
}

export async function approveManagedDraft(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const { payload, order } = await ownedOrder(code, user)
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  const remaining = Math.max(0, order.total - order.paid)
  try {
    const { listReviewRounds, decideReviewRound } = await import('./reviewRounds')
    const rounds = await listReviewRounds(code)
    const round = rounds.find(r => r.version === order.version && r.stage === 'client')
    if (!round) return { ok: false, error: 'Chờ Studio hoàn tất QC và mở vòng khách.' }
    await decideReviewRound({ code, roundId: round.id, decision: 'approved' })
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không lưu được quyết định.' } }
  if (!remaining) return { ok: true }
  const pending = await payload.find({ collection: 'payments', where: { and: [{ order: { equals: order.id } }, { kind: { equals: 'final' } }, { status: { equals: 'pending' } }] }, user, overrideAccess: false, depth: 0, limit: 1 })
  return { ok: true, paymentId: pending.docs[0] ? String(pending.docs[0].id) : undefined }
}

export async function createManagedRevisionPayment(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const { payload, order } = await ownedOrder(code, user)
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status === 'canceled' || order.status === 'completed') return { ok: false, error: 'Đơn hàng không thể mua thêm lượt sửa.' }
  const settings = await payload.findGlobal({ slug: 'studio-settings', depth: 0, user, overrideAccess: false })
  return { ok: true, paymentId: await createIntent(payload, user, order, 'revision', settings.extraRevision) }
}

export async function createManagedPlanPayment(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const plans = await payload.find({
    collection: 'plans',
    where: { code: { equals: code }, active: { equals: true } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
  })
  const plan = plans.docs[0]
  if (!plan) return { ok: false, error: 'Gói dịch vụ không còn mở bán.' }
  const payment = await payload.create({
    collection: 'payments',
    data: {
      reference: 'pending',
      customer: user.id,
      plan: plan.id,
      kind: 'plan',
      method: 'qr',
      amount: plan.price,
      status: 'pending',
      expiresAt: new Date().toISOString(),
    },
    context: { trustedPlanIntent: true },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true, paymentId: String(payment.id) }
}

export async function payManagedFinalWithCredit(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const { payload, order } = await ownedOrder(code, user)
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status !== 'awaiting_final') return { ok: false, error: 'Đơn chưa đến bước thanh toán phần còn lại.' }

  return (await import('../document-safety.server')).atomicFinalCredit(String(user.id), String(order.id))
}

export async function payManagedDepositWithCredit(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const { order } = await ownedOrder(code, user)
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status !== 'awaiting_deposit') return { ok: false, error: 'Đơn không còn chờ đặt cọc.' }
  return (await import('../document-safety.server')).atomicDepositCredit(String(user.id), String(order.id))
}

export async function payManagedPartialDepositWithCredit(code: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const { payload, order } = await ownedOrder(code, user)
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  if (order.status !== 'awaiting_deposit') return { ok: false, error: 'Đơn không còn chờ đặt cọc.' }

  const pendingRes = await payload.find({
    collection: 'payments',
    where: { and: [{ order: { equals: order.id } }, { kind: { equals: 'deposit' } }, { status: { equals: 'pending' } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const pending = pendingRes.docs[0]
  if (!pending) return { ok: false, error: 'Chưa có yêu cầu đặt cọc cho đơn này.' }

  const txId = `credit-partial-deposit-${order.id}`
  const existingTx = await payload.find({
    collection: 'credit-transactions',
    where: { id: { equals: txId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (existingTx.docs[0]) {
    return { ok: true, paymentId: String(pending.id) }
  }

  const ledger = await payload.find({
    collection: 'credit-transactions',
    where: { customer: { equals: user.id } },
    limit: 0,
    depth: 0,
    overrideAccess: true,
  })
  const balance = ledger.docs.reduce((sum, entry) => sum + Number(entry.amount ?? 0), 0)
  if (balance <= 0) return { ok: false, error: 'Tài khoản chưa có credit để kết hợp.' }
  if (balance >= pending.amount) {
    return (await import('../document-safety.server')).atomicDepositCredit(String(user.id), String(order.id))
  }

  const creditUsed = Math.floor(balance)
  const remainingQr = pending.amount - creditUsed
  const nowIso = new Date().toISOString()

  const creditPayment = await payload.create({
    collection: 'payments',
    data: {
      reference: `CREDIT-PART-${order.code}`,
      customer: user.id,
      order: order.id,
      quote: typeof pending.quote === 'object' ? pending.quote?.id : pending.quote,
      kind: 'deposit',
      method: 'credit',
      amount: creditUsed,
      status: 'paid',
      paidAt: nowIso,
      expiresAt: nowIso,
      gatewayReference: `CREDIT-PART-${order.id}`,
    } as never,
    depth: 0,
    overrideAccess: true,
  })

  await payload.create({
    collection: 'credit-transactions',
    data: {
      id: txId,
      customer: user.id,
      order: order.id,
      payment: creditPayment.id,
      amount: -creditUsed,
      text: `Trừ một phần cọc ${order.code}`,
    } as never,
    depth: 0,
    overrideAccess: true,
  })

  await payload.update({
    collection: 'payments',
    id: pending.id,
    data: { amount: remainingQr },
    depth: 0,
    overrideAccess: true,
  })

  await payload.update({
    collection: 'orders',
    id: order.id,
    data: { paid: Math.min(order.total, (order.paid ?? 0) + creditUsed) },
    context: { trustedPaymentSettlement: true },
    depth: 0,
    overrideAccess: true,
  })

  return { ok: true, paymentId: String(pending.id) }
}
export async function cancelManagedSubscription(): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'subscriptions',
    where: { customer: { equals: user.id } },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const subscription = result.docs[0]
  if (!subscription) return { ok: false, error: 'Bạn chưa có gói đang hoạt động.' }
  await payload.update({
    collection: 'subscriptions',
    id: subscription.id,
    data: { status: 'cancel_at_period_end' },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function renewManagedPayment(id: string): Promise<PaymentResult> {
  const user = await currentCustomer()
  if (!user) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  const payload = await getPayloadClient()
  const previous = await payload.findByID({ collection: 'payments', id, depth: 0, user, overrideAccess: false })
  if (previous.kind === 'resource') {
    const purchaseID = previous.resourcePurchase && typeof previous.resourcePurchase === 'object' ? previous.resourcePurchase.id : previous.resourcePurchase
    if (!purchaseID) return { ok: false, error: 'Giao dịch không còn liên kết tài nguyên.' }
    const purchase = await payload.findByID({ collection: 'digital-purchases' as never, id: purchaseID, depth: 0, user, overrideAccess: false }) as unknown as { id: string | number; amount: number; status: string }
    if (purchase.status !== 'pending') return { ok: false, error: 'Tài nguyên này đã được xử lý.' }
    const created = await payload.create({
      collection: 'payments',
      data: {
        reference: 'pending', customer: user.id, resourcePurchase: purchase.id, kind: 'resource',
        method: 'qr', amount: purchase.amount, status: 'pending', expiresAt: new Date().toISOString(),
      } as never,
      context: { trustedResourceIntent: true },
      depth: 0,
      user,
      overrideAccess: false,
    })
    await payload.update({
      collection: 'digital-purchases' as never,
      id: purchase.id,
      data: { payment: created.id } as never,
      context: { trustedResourceFulfillment: true },
      depth: 0,
      user,
      overrideAccess: false,
    })
    return { ok: true, paymentId: String(created.id) }
  }
  if (previous.kind === 'plan') {
    const planID = typeof previous.plan === 'object' ? previous.plan?.id : previous.plan
    if (!planID) return { ok: false, error: 'Giao dịch không còn liên kết gói.' }
    const created = await payload.create({
      collection: 'payments',
      data: {
        reference: 'pending', customer: user.id, plan: planID, kind: 'plan',
        method: 'qr', amount: previous.amount, status: 'pending', expiresAt: new Date().toISOString(),
      },
      context: { trustedPlanIntent: true },
      depth: 0,
      user,
      overrideAccess: false,
    })
    return { ok: true, paymentId: String(created.id) }
  }
  const orderID = previous.order && typeof previous.order === 'object' ? previous.order.id : previous.order
  if (!orderID) return { ok: false, error: 'Giao dịch không còn liên kết đơn hàng.' }
  const order = await payload.findByID({ collection: 'orders', id: orderID, depth: 0, user, overrideAccess: false })
  if (previous.kind === 'deposit') {
    const quoteID = typeof previous.quote === 'object' ? previous.quote?.id : previous.quote
    if (!quoteID) return { ok: false, error: 'Giao dịch không còn liên kết báo giá.' }
    const created = await payload.create({
      collection: 'payments',
      data: {
        reference: 'pending', customer: user.id, order: order.id, quote: quoteID, kind: 'deposit',
        method: 'qr', amount: previous.amount, status: 'pending', expiresAt: new Date().toISOString(),
      },
      depth: 0,
      user,
      overrideAccess: false,
    })
    return { ok: true, paymentId: String(created.id) }
  }
  if (previous.kind !== 'final' && previous.kind !== 'revision') return { ok: false, error: 'Loại giao dịch này chưa hỗ trợ tạo lại.' }
  const amount = previous.kind === 'final' ? Math.max(0, order.total - order.paid) : previous.amount
  if (!amount) return { ok: false, error: 'Giao dịch đã được thanh toán đủ.' }
  return { ok: true, paymentId: await createIntent(payload, user, order, previous.kind, amount) }
}

export async function settlePaymentDocument(
  id: string,
  gatewayReference?: string,
  actorUser?: User,
): Promise<{ ok: true; alreadyPaid?: boolean } | { ok: false; error: string }> {
  const overrideAccess = !actorUser
  const payload = await getPayloadClient()
  const payment = await payload.findByID({ collection: 'payments', id, depth: 0, user: actorUser, overrideAccess })
  const resourcePurchaseID = payment.kind === 'resource'
    ? (payment.resourcePurchase && typeof payment.resourcePurchase === 'object' ? payment.resourcePurchase.id : payment.resourcePurchase)
    : undefined
  if (payment.kind === 'resource' && !resourcePurchaseID) return { ok: false, error: 'Giao dịch không còn liên kết tài nguyên.' }
  const planID = payment.kind === 'plan' ? (payment.plan && typeof payment.plan === 'object' ? payment.plan.id : payment.plan) : undefined
  if (payment.kind === 'plan' && !planID) return { ok: false, error: 'Giao dịch không còn liên kết gói.' }
  const plan = planID
    ? await payload.findByID({ collection: 'plans', id: planID, depth: 0, overrideAccess })
    : undefined
  if (payment.status === 'expired' || payment.status === 'failed') return { ok: false, error: 'Giao dịch đã đóng; kiểm tra chứng từ trước khi đối soát riêng.' }
  const wasPaid = payment.status === 'paid'
  if (!wasPaid) {
    await payload.update({
      collection: 'payments',
      id: payment.id,
      data: {
        status: 'paid',
        paidAt: new Date().toISOString(),
        gatewayReference: gatewayReference?.trim().slice(0, 160) || `MANUAL-${Date.now()}`,
      },
      depth: 0,
      user: actorUser,
      overrideAccess,
    })
  }
  if (payment.kind === 'plan') {
    const customerID = typeof payment.customer === 'object' ? payment.customer.id : payment.customer
    if (!plan) return { ok: false, error: 'Không tìm thấy gói dịch vụ.' }
    const credits = await payload.find({
      collection: 'credit-transactions',
      where: { payment: { equals: payment.id } },
      limit: 1,
      depth: 0,
      user: actorUser,
      overrideAccess,
    })
    if (credits.docs[0]) return { ok: true, alreadyPaid: wasPaid }
    const subscriptions = await payload.find({
      collection: 'subscriptions',
      where: { customer: { equals: customerID } },
      limit: 1,
      depth: 0,
      user: actorUser,
      overrideAccess,
    })
    const settledAt = payment.paidAt ? new Date(payment.paidAt).getTime() : Date.now()
    const renewAt = new Date(settledAt + 30 * 24 * 3600_000).toISOString()
    if (subscriptions.docs[0]) {
      await payload.update({
        collection: 'subscriptions',
        id: subscriptions.docs[0].id,
        data: { plan: plan.id, status: 'active', renewAt },
        depth: 0,
        user: actorUser,
        overrideAccess,
      })
    } else {
      await payload.create({
        collection: 'subscriptions',
        data: { customer: customerID, plan: plan.id, status: 'active', renewAt },
        depth: 0,
        user: actorUser,
        overrideAccess,
      })
    }
    await payload.create({
      collection: 'credit-transactions',
      data: {
        customer: customerID,
        amount: plan.creditAmount,
        text: `Nạp credit gói ${plan.name}`,
        payment: payment.id,
      },
      depth: 0,
      user: actorUser,
      overrideAccess,
    })
    return { ok: true, alreadyPaid: wasPaid }
  }
  if (payment.kind === 'resource' && resourcePurchaseID) {
    await fulfillDigitalPurchase(payload, actorUser, resourcePurchaseID, payment.id, overrideAccess)
    return { ok: true, alreadyPaid: wasPaid }
  }
  const orderID = payment.order && typeof payment.order === 'object' ? payment.order.id : payment.order
  if (!orderID) return { ok: false, error: 'Giao dịch không còn liên kết đơn hàng.' }
  const order = await payload.findByID({ collection: 'orders', id: orderID, depth: 0, user: actorUser, overrideAccess })
  const paid = await payload.find({
    collection: 'payments',
    where: { and: [{ order: { equals: order.id } }, { status: { equals: 'paid' } }] },
    limit: 0,
    depth: 0,
    user: actorUser,
    overrideAccess,
  })
  const paidTotal = Math.min(order.total, paid.docs.filter((item) => item.kind !== 'revision').reduce((sum, item) => sum + item.amount, 0))
  const revisionCount = paid.docs.filter((item) => item.kind === 'revision').length
  const status = ['completed', 'canceled'].includes(order.status) ? order.status : paidTotal >= order.total ? 'completed' : payment.kind === 'deposit' ? 'active' : order.status
  const jobState = status === 'completed' ? 'completed' : payment.kind === 'deposit' && order.jobState === 'queued' ? 'queued' : order.jobState
  await payload.update({
    collection: 'orders',
    id: order.id,
    data: { paid: paidTotal, status, jobState, extraRevisions: (order.extraRevisions ?? 0) + Math.max(0, revisionCount - (order.paidRevisionCount ?? 0)), paidRevisionCount: revisionCount, ...(status === 'completed' && !order.completedAt ? { completedAt: new Date().toISOString() } : {}) },
    context: { trustedPaymentSettlement: true },
    depth: 0,
    user: actorUser,
    overrideAccess,
  })
  return { ok: true, alreadyPaid: wasPaid }
}

export async function settleManagedPayment(id: string, gatewayReference?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || !hasStaffPermission(user, 'finance.manage')) return { ok: false, error: 'Bạn không có quyền đối soát thanh toán.' }
  const res = await settlePaymentDocument(id, gatewayReference, user)
  return res.ok ? { ok: true } : res
}

export type ManualDepositInput = { quoteCode?: string; orderCode?: string; reference: string; reason: string }
export type ManualDepositResult = { ok: true; orderCode: string; alreadyPaid?: boolean } | { ok: false; error: string }

/**
 * Xác nhận đã nhận cọc THỦ CÔNG (dùng khi khách chuyển khoản ngoài cổng, hoặc để kiểm thử/duyệt luồng).
 * Đi đúng đường của một khoản cọc đã thanh toán: chấp nhận báo giá → tạo đơn (nếu chưa có) → tạo giao dịch cọc →
 * settlePaymentDocument (cùng hàm webhook payOS/SePay dùng) → đơn chuyển "Đang làm" và vào hàng đợi.
 * Bắt buộc quyền finance.manage, mã tham chiếu và lý do; ghi nhật ký vào sự kiện nội bộ của đơn và module-audit.
 */
export async function confirmManualDeposit(input: ManualDepositInput): Promise<ManualDepositResult> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false || !hasStaffPermission(user, 'finance.manage')) {
    return { ok: false, error: 'Bạn không có quyền xác nhận thanh toán (cần quyền quản lý tài chính).' }
  }
  const reference = String(input?.reference ?? '').trim()
  const reason = String(input?.reason ?? '').trim()
  if (reference.length < 3 || reference.length > 80) return { ok: false, error: 'Nhập mã tham chiếu/chứng từ (3–80 ký tự).' }
  if (reason.length < 5 || reason.length > 300) return { ok: false, error: 'Nhập lý do xác nhận thủ công (5–300 ký tự).' }
  if (!input.quoteCode && !input.orderCode) return { ok: false, error: 'Thiếu mã báo giá hoặc mã đơn.' }
  const payload = await getPayloadClient()
  const one = async (collection: 'quotes' | 'orders', code: string) =>
    (await payload.find({ collection, where: { code: { equals: code } }, limit: 1, depth: 0, user, overrideAccess: false })).docs[0]

  let order = input.orderCode ? await one('orders', input.orderCode) : undefined
  if (input.orderCode && !order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  let quote = input.quoteCode ? await one('quotes', input.quoteCode) : undefined
  if (input.quoteCode && !quote) return { ok: false, error: 'Không tìm thấy báo giá.' }
  if (!quote && order?.quote) quote = await payload.findByID({ collection: 'quotes', id: typeof order.quote === 'object' ? order.quote.id : order.quote, depth: 0, user, overrideAccess: false })
  if (!order && quote) {
    order = (await payload.find({ collection: 'orders', where: { quote: { equals: quote.id } }, limit: 1, depth: 0, user, overrideAccess: false })).docs[0]
  }
  if (!order) {
    if (!quote) return { ok: false, error: 'Không tìm thấy báo giá.' }
    if (quote.status === 'rejected') return { ok: false, error: 'Báo giá đã bị từ chối; hãy gửi báo giá mới.' }
    if (quote.status === 'expired' || (quote.status === 'sent' && Date.parse(quote.expiresAt) < Date.now())) return { ok: false, error: 'Báo giá đã hết hạn; hãy gửi báo giá mới trước khi xác nhận cọc.' }
    if (!hasStaffPermission(user, 'work.manage')) return { ok: false, error: 'Báo giá chưa có đơn; cần thêm quyền quản lý việc để tạo đơn.' }
    const serviceID = typeof quote.service === 'object' ? quote.service.id : quote.service
    const service = await payload.findByID({ collection: 'services', id: serviceID, depth: 0, overrideAccess: false })
    const orderCode = `AIS-${Date.now().toString(36).toUpperCase()}`
    order = await payload.create({
      collection: 'orders',
      data: {
        code: orderCode, customer: typeof quote.customer === 'object' ? quote.customer.id : quote.customer, quote: quote.id, service: service.id,
        brand: quote.brand, brief: quote.brief, status: 'awaiting_deposit', jobState: 'queued', total: quote.total, paid: 0, version: 0,
        includedRevisions: quote.includedRevisions, usedRevisions: 0, extraRevisions: 0,
        dueAt: new Date(Date.now() + (quote.rush ? 1 : service.slaDays) * 24 * 3600_000).toISOString(),
      },
      depth: 0,
      user,
      overrideAccess: false,
    })
  }
  if (quote && quote.status === 'sent' && hasStaffPermission(user, 'work.manage')) {
    await payload.update({ collection: 'quotes', id: quote.id, data: { status: 'accepted', order: order.id }, depth: 0, user, overrideAccess: false })
  }
  if (order.status === 'canceled') return { ok: false, error: 'Đơn đã hủy.' }
  const depositAmount = quote?.depositAmount ?? (order.total < 500_000 ? order.total : Math.round(order.total * 0.5))
  if (order.status !== 'awaiting_deposit' || order.paid >= depositAmount) return { ok: true, orderCode: order.code, alreadyPaid: true }
  const customerID = typeof order.customer === 'object' ? order.customer.id : order.customer
  const pending = (await payload.find({
    collection: 'payments',
    where: { and: [{ order: { equals: order.id } }, { kind: { equals: 'deposit' } }, { status: { equals: 'pending' } }] },
    limit: 1, depth: 0, user, overrideAccess: false,
  })).docs[0]
  const amount = Math.max(0, depositAmount - (order.paid ?? 0))
  // Giao dịch QR cũ (nếu có) giữ nguyên để đối soát; khoản thủ công là chứng từ riêng có tiền tố THU-CONG.
  if (pending) await payload.update({ collection: 'payments', id: pending.id, data: { status: 'expired' }, depth: 0, user, overrideAccess: false })
  const payment = await payload.create({
    collection: 'payments',
    data: {
      reference: `THU-CONG-${order.code}-${Date.now().toString(36).toUpperCase()}`,
      customer: customerID, order: order.id, quote: quote?.id ?? null, kind: 'deposit', method: 'qr', amount,
      status: 'pending', expiresAt: new Date().toISOString(),
    },
    depth: 0, user, overrideAccess: false,
  })
  const settled = await settlePaymentDocument(String(payment.id), `THU-CONG ${reference}`.slice(0, 160), user)
  if (!settled.ok) return settled
  const by = (user as { name?: string; email?: string }).name || (user as { email?: string }).email || 'Nhân sự'
  const text = `Xác nhận đã nhận cọc THỦ CÔNG ${amount.toLocaleString('vi-VN')}đ · Mã tham chiếu: ${reference} · Lý do: ${reason} · Người xác nhận: ${by}`
  const fresh = await payload.findByID({ collection: 'orders', id: order.id, depth: 0, user, overrideAccess: false })
  const events = Array.isArray(fresh.events) ? fresh.events : []
  await payload.update({
    collection: 'orders', id: order.id,
    data: { events: [...events, { id: `manual-deposit-${payment.id}`, t: Date.now(), actor: 'admin', text, internal: true }] },
    context: { trustedPaymentSettlement: true }, depth: 0, user, overrideAccess: false,
  })
  await payload.create({ collection: 'module-audit', data: { id: crypto.randomUUID(), actor: user.id, text: `${order.code}: ${text}`, createdAt: new Date().toISOString() }, overrideAccess: true, depth: 0 })
  return { ok: true, orderCode: order.code }
}
