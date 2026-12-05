import { getPayloadClient } from '@/workos/lib/payload'
import { extractPaymentReference, normalizePaymentRef, parsePaymentWebhookPayload } from '@/workos/lib/payment-gateway'
import { settlePaymentDocument } from './actions/payment'

type PaymentDoc = {
  id: string
  reference: string
  amount: number
  status: 'pending' | 'paid' | 'expired' | 'failed'
}

export async function handlePaymentWebhookRequest(request: Request): Promise<Response> {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, error: 'Payload JSON không hợp lệ.' }, { status: 400 })
  }

  const parsed = parsePaymentWebhookPayload(
    body,
    {
      authorization: request.headers.get('authorization'),
      payosSignature: request.headers.get('x-payos-signature'),
    },
    {
      webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET,
      sepayApiKey: process.env.SEPAY_API_KEY,
      payosChecksumKey: process.env.PAYOS_CHECKSUM_KEY,
    },
  )

  if (!parsed.ok) {
    return Response.json(
      { ok: parsed.status === 200, message: parsed.error },
      { status: parsed.status },
    )
  }

  const { event } = parsed
  if (event.amount <= 0) {
    return Response.json({ ok: true, ignored: true, reason: 'Số tiền không dương.' }, { status: 200 })
  }

  const payload = await getPayloadClient()
  const paymentsResult = await payload.find({
    collection: 'payments',
    limit: 500,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })
  const payments = paymentsResult.docs as unknown as PaymentDoc[]
  const knownRefs = payments.map((item) => item.reference).filter(Boolean)
  const matchedRef = extractPaymentReference(event.referenceText, knownRefs)

  if (!matchedRef) {
    return Response.json({ ok: true, matched: false, reason: 'Không tìm thấy mã tham chiếu giao dịch.' }, { status: 200 })
  }

  const targetNormalized = normalizePaymentRef(matchedRef)
  const payment = payments.find((item) => normalizePaymentRef(item.reference) === targetNormalized)
  if (!payment) {
    return Response.json({ ok: true, matched: false, ref: matchedRef }, { status: 200 })
  }

  if (payment.status === 'paid') {
    return Response.json({ ok: true, idempotent: true, paymentId: payment.id }, { status: 200 })
  }

  if (event.amount < payment.amount) {
    return Response.json(
      { ok: false, error: 'Số tiền chuyển khoản nhỏ hơn số tiền cần thanh toán.', expected: payment.amount, received: event.amount },
      { status: 422 },
    )
  }

  const result = await settlePaymentDocument(String(payment.id), `${event.provider.toUpperCase()}-${event.gatewayReference}`)
  if (!result.ok) {
    return Response.json({ ok: false, error: result.error }, { status: 409 })
  }

  await (await import('./notification-action-hooks.server')).recordNotificationEvents()
  return Response.json({ ok: true, paymentId: payment.id, alreadyPaid: result.alreadyPaid ?? false }, { status: 200 })
}
