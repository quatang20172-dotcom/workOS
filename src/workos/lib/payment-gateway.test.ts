import { describe, expect, it } from 'vitest'
import {
  buildVietQrUrl,
  computePayosSignature,
  extractPaymentReference,
  normalizePaymentRef,
  parsePaymentWebhookPayload,
  resolveVietQrBankCode,
} from './payment-gateway'

describe('payment-gateway helpers', () => {
  it('resolves common Vietnamese bank names and builds valid VietQR URLs', () => {
    expect(resolveVietQrBankCode('MB Bank · Ngân hàng Quân Đội')).toBe('MB')
    expect(resolveVietQrBankCode('Vietcombank')).toBe('VCB')
    expect(resolveVietQrBankCode('Techcombank')).toBe('TCB')

    const url = buildVietQrUrl({
      bankName: 'MB Bank · Ngân hàng Quân Đội',
      bankAccount: '0901 2345 6789',
      accountName: 'HKD AI STUDIO',
      amount: 500000,
      ref: 'TT-ABC123',
    })
    expect(url).toContain('https://img.vietqr.io/image/MB-090123456789-compact2.png?')
    expect(url).toContain('amount=500000')
    expect(url).toContain('addInfo=TT-ABC123')
  })

  it('extracts payment reference even when bank strips hyphens', () => {
    expect(normalizePaymentRef('TT-abc-123')).toBe('TTABC123')
    expect(extractPaymentReference('CHUYEN KHOAN TTABC123 090123', ['TT-ABC123'])).toBe('TT-ABC123')
    expect(extractPaymentReference('Thanh toan TT-XYZ999 ngay')).toBe('TT-XYZ999')
  })

  it('verifies and parses SePay webhooks', () => {
    const res = parsePaymentWebhookPayload(
      {
        id: 101,
        transferType: 'in',
        transferAmount: 500000,
        content: 'MBVCB.12345.TT-ABC123.CT',
        referenceCode: 'FT26330001',
      },
      { authorization: 'Apikey sepay-secret-123' },
      { sepayApiKey: 'sepay-secret-123' },
    )
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.event.provider).toBe('sepay')
      expect(res.event.amount).toBe(500000)
      expect(res.event.gatewayReference).toBe('FT26330001')
    }

    const bad = parsePaymentWebhookPayload(
      { transferType: 'in', transferAmount: 500000, content: 'TT-ABC123' },
      { authorization: 'Apikey wrong-key' },
      { sepayApiKey: 'sepay-secret-123' },
    )
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.status).toBe(401)
  })

  it('verifies HMAC-SHA256 signature and parses payOS webhooks', () => {
    const checksumKey = 'payos-checksum-key-xyz'
    const data = {
      orderCode: 123456,
      amount: 1200000,
      description: 'TT-ORDER99',
      reference: 'PAYOS-REF-99',
    }
    const signature = computePayosSignature(data, checksumKey)

    const res = parsePaymentWebhookPayload(
      { code: '00', data, signature },
      {},
      { payosChecksumKey: checksumKey },
    )
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.event.provider).toBe('payos')
      expect(res.event.amount).toBe(1200000)
      expect(res.event.referenceText).toBe('TT-ORDER99')
    }

    const tampered = parsePaymentWebhookPayload(
      { code: '00', data: { ...data, amount: 1000 }, signature },
      {},
      { payosChecksumKey: checksumKey },
    )
    expect(tampered.ok).toBe(false)
    if (!tampered.ok) expect(tampered.status).toBe(401)
  })
})
