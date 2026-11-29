import { createHmac, timingSafeEqual } from 'node:crypto'
export { buildVietQrUrl, resolveVietQrBankCode } from './vietqr'

export function normalizePaymentRef(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function extractPaymentReference(content: string, knownRefs?: string[]): string | null {
  const text = content.trim()
  if (!text) return null

  if (knownRefs?.length) {
    const normalizedText = normalizePaymentRef(text)
    for (const ref of knownRefs) {
      const normalizedRef = normalizePaymentRef(ref)
      if (normalizedRef && normalizedText.includes(normalizedRef)) return ref
    }
  }

  const dashedMatch = text.match(/\b(?:TT|AIS)[A-Z0-9-]{4,32}\b/i)
  if (dashedMatch) return dashedMatch[0].toUpperCase()
  return null
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

export function verifyWebhookBearerOrApiKey(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !expectedSecret) return false
  const trimmed = authHeader.trim()
  const match = trimmed.match(/^(?:Bearer|Apikey)\s+(.+)$/i)
  const token = (match ? match[1] : trimmed).trim()
  return safeEqual(token, expectedSecret.trim())
}

export function computePayosSignature(data: Record<string, unknown>, checksumKey: string): string {
  const sorted = Object.keys(data)
    .sort()
    .map((key) => {
      const value = data[key]
      const normalized = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
      return `${key}=${normalized}`
    })
    .join('&')
  return createHmac('sha256', checksumKey).update(sorted).digest('hex')
}

export function verifyPayosSignature(data: Record<string, unknown>, signature: string, checksumKey: string): boolean {
  if (!signature || !checksumKey) return false
  const expected = computePayosSignature(data, checksumKey)
  return safeEqual(signature.trim().toLowerCase(), expected.toLowerCase())
}

export type ParsedPaymentWebhook = {
  provider: 'sepay' | 'payos' | 'generic'
  referenceText: string
  amount: number
  gatewayReference: string
}

export function parsePaymentWebhookPayload(
  body: Record<string, unknown>,
  headers: { authorization?: string | null; payosSignature?: string | null },
  secrets: { webhookSecret?: string; sepayApiKey?: string; payosChecksumKey?: string },
): { ok: true; event: ParsedPaymentWebhook } | { ok: false; status: number; error: string } {
  const auth = headers.authorization ?? null

  // 1. payOS webhook format: { code: "00", data: { amount, description, reference, ... }, signature }
  if (body.data && typeof body.data === 'object' && !Array.isArray(body.data)) {
    const data = body.data as Record<string, unknown>
    const sig = String(body.signature ?? headers.payosSignature ?? '')
    const authorizedByKey = Boolean(secrets.webhookSecret && verifyWebhookBearerOrApiKey(auth, secrets.webhookSecret))
    const authorizedByHmac = Boolean(secrets.payosChecksumKey && verifyPayosSignature(data, sig, secrets.payosChecksumKey))
    if (!authorizedByKey && !authorizedByHmac) {
      return { ok: false, status: 401, error: 'Chữ ký payOS không hợp lệ.' }
    }
    if (body.code !== undefined && String(body.code) !== '00') {
      return { ok: false, status: 200, error: 'Giao dịch payOS không thành công.' }
    }
    const amount = Number(data.amount ?? 0)
    const description = String(data.description ?? data.orderCode ?? '')
    const reference = String(data.reference ?? data.paymentLinkId ?? data.orderCode ?? `PAYOS-${Date.now()}`)
    return {
      ok: true,
      event: { provider: 'payos', referenceText: description, amount, gatewayReference: reference },
    }
  }

  // 2. SePay webhook format: { transferType: "in", transferAmount, content, referenceCode, id }
  if ('transferType' in body || 'transferAmount' in body) {
    const sepaySecret = secrets.sepayApiKey || secrets.webhookSecret || ''
    if (!sepaySecret || !verifyWebhookBearerOrApiKey(auth, sepaySecret)) {
      return { ok: false, status: 401, error: 'API Key SePay không hợp lệ.' }
    }
    if (String(body.transferType ?? 'in').toLowerCase() !== 'in') {
      return { ok: false, status: 200, error: 'Bỏ qua giao dịch tiền ra.' }
    }
    const amount = Number(body.transferAmount ?? 0)
    const content = String(body.content ?? body.description ?? '')
    const gatewayReference = String(body.referenceCode ?? body.id ?? `SEPAY-${Date.now()}`)
    return {
      ok: true,
      event: { provider: 'sepay', referenceText: content, amount, gatewayReference },
    }
  }

  // 3. Generic signed webhook: { reference, amount, gatewayReference }
  if (!secrets.webhookSecret || !verifyWebhookBearerOrApiKey(auth, secrets.webhookSecret)) {
    return { ok: false, status: 401, error: 'Xác thực webhook không hợp lệ.' }
  }
  const amount = Number(body.amount ?? 0)
  const referenceText = String(body.reference ?? body.content ?? '')
  const gatewayReference = String(body.gatewayReference ?? `WEBHOOK-${Date.now()}`)
  return {
    ok: true,
    event: { provider: 'generic', referenceText, amount, gatewayReference },
  }
}
