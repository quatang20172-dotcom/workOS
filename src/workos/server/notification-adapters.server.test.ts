import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { channelConfiguration, sendNotification, normalizePhone } from './notification-adapters.server'
import { notificationContent, outboxSettingsSchema, type OutboxEntry } from '@/workos/lib/notification-outbox'
const fetchMock = vi.fn()
const settings = outboxSettingsSchema.parse({})
const row = (channel: OutboxEntry['channel']): OutboxEntry => ({ id: 'a'.repeat(48), event: 'quote_sent', job: 'q', recipient: 'c', channel, payload: notificationContent('quote_sent', 'BG-1'), status: 'pending', attempts: 1, lastError: '', nextAttemptAt: '', createdAt: '', updatedAt: '' })
beforeEach(() => { vi.stubEnv('APP_URL', 'https://studio.example'); vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset(); for (const key of ['NOTIFICATION_EMAIL_PROVIDER', 'RESEND_API_KEY', 'NOTIFICATION_EMAIL_FROM', 'ZBS_ACCESS_TOKEN', 'ZBS_OA_APPROVED']) vi.stubEnv(key, '') })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
it('does not call external services without complete configuration', async () => {
  expect(channelConfiguration(row('email'), settings)).toContain('Chưa cấu hình')
  await expect(sendNotification(row('email'), { email: 'c@example.com' }, settings)).rejects.toThrow('Chưa cấu hình')
  vi.stubEnv('ZBS_ACCESS_TOKEN', 'test-token')
  await expect(sendNotification(row('zns'), { phone: '0901234567' }, settings)).rejects.toThrow('đã tắt')
  expect(fetchMock).not.toHaveBeenCalled()
  expect(await sendNotification(row('in_app'), {}, settings)).toEqual({ providerId: 'in-app' })
})
it('sends Vietnamese plain text through Resend with a stable idempotency header', async () => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 'studio@example.com')
  fetchMock.mockResolvedValue(Response.json({ id: 'provider-id' }))
  expect(await sendNotification(row('email'), { email: 'c@example.com' }, settings)).toEqual({ providerId: 'provider-id' })
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.resend.com/emails')
  expect(options.headers['Idempotency-Key']).toBe(row('email').id)
  expect(JSON.parse(options.body).text).toContain('Báo giá BG-1 đã sẵn sàng.')
  expect(JSON.parse(options.body).html).toContain('lang="vi"')
  expect(options.signal).toBeInstanceOf(AbortSignal)
})
it('uses the ZBS phone API only after server approval, token and template configuration', async () => {
  vi.stubEnv('ZBS_OA_APPROVED', 'true'); vi.stubEnv('ZBS_ACCESS_TOKEN', 'test')
  const configured = outboxSettingsSchema.parse({ quote_sent: { zns: true, templateId: 'approved123' } })
  vi.stubEnv('ZBS_OA_APPROVED', '')
  await expect(sendNotification(row('zns'), { phone: '0901234567' }, configured)).rejects.toThrow('chưa xác nhận')
  vi.stubEnv('ZBS_OA_APPROVED', 'true')
  fetchMock.mockResolvedValue(Response.json({ error: 0, data: { msg_id: 'zbs-id' } }))
  await sendNotification(row('zns'), { phone: '0901 234 567' }, configured)
  expect(fetchMock.mock.calls[0][0]).toBe('https://business.openapi.zalo.me/message/template')
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ phone: '84901234567', template_id: 'approved123', tracking_id: row('zns').id })
  expect(normalizePhone('+84 901 234 567')).toBe('84901234567')
  fetchMock.mockResolvedValue(Response.json({ error: -1, message: 'private provider text' }))
  await expect(sendNotification(row('zns'), { phone: '0901234567' }, configured)).rejects.toThrow('ZNS từ chối')
})
it('retries email network ambiguity using provider idempotency without exposing raw errors', async () => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 's@example.com')
  fetchMock.mockRejectedValue(new Error('secret'))
  await expect(sendNotification(row('email'), { email: 'c@example.com' }, settings)).rejects.toMatchObject({ uncertain: false, retryable: true })
})

it.each([429, 500, 502, 503])('retries transient HTTP %i without storing provider bodies', async status => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 's@example.com')
  fetchMock.mockResolvedValue(new Response('private provider data', { status }))
  await expect(sendNotification(row('email'), { email: 'c@example.com' }, settings)).rejects.toMatchObject({ uncertain: false, retryable: true, message: expect.stringContaining(`HTTP ${status}`) })
})
it.each([400, 401, 403, 409, 422])('fails permanent HTTP %i with a safe Vietnamese reason', async status => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 's@example.com')
  fetchMock.mockResolvedValue(new Response('private provider data', { status }))
  await expect(sendNotification(row('email'), { email: 'c@example.com' }, settings)).rejects.toMatchObject({ uncertain: false, retryable: false, message: expect.stringContaining(`HTTP ${status}`) })
})
it('retries aborted email requests with the same idempotency key', async () => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 's@example.com')
  fetchMock.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError')).mockResolvedValueOnce(Response.json({ id: 'same-email' }))
  await expect(sendNotification(row('email'), { email: 'c@example.com' }, settings)).rejects.toMatchObject({ uncertain: false, retryable: true })
  await sendNotification(row('email'), { email: 'c@example.com' }, settings)
  expect(fetchMock.mock.calls.map(call => call[1].headers['Idempotency-Key'])).toEqual([row('email').id, row('email').id])
})
