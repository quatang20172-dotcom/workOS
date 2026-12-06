import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notificationEvents, outboxSettingsSchema } from '@/workos/lib/notification-outbox'
const m = vi.hoisted(() => ({ user: vi.fn(), find: vi.fn(), findByID: vi.fn(), readSettings: vi.fn(), writeSettings: vi.fn(), enqueue: vi.fn(), settings: vi.fn(), process: vi.fn(), replace: vi.fn(), tick: vi.fn() }))
vi.mock('../collections/settings-cas.server', () => ({ readStudioSettingsRaw: m.readSettings, writeStudioSettings: m.writeSettings }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.user } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../notification-outbox.server', () => ({ enqueueCandidate: m.enqueue, outboxSettings: m.settings, processOutbox: m.process, replaceOutbox: m.replace, tickOutbox: m.tick, serializeOutbox: (work: () => Promise<unknown>) => work() }))
import { getNotificationOutbox, runNotificationOutbox, saveNotificationOutbox, retryNotificationOutbox, testNotificationOutbox } from './notificationOutbox'
beforeEach(() => {
  vi.clearAllMocks(); m.user.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin', active: true })
  m.find.mockResolvedValue({ docs: [] })
  m.readSettings.mockResolvedValue({})
  m.settings.mockResolvedValue(outboxSettingsSchema.parse({})); m.replace.mockResolvedValue(true)
})
it('rejects guests, customers, staff and inactive admins before work', async () => {
  for (const user of [null, { role: 'customer' }, { role: 'staff' }, { role: 'admin', active: false }]) {
    m.user.mockResolvedValue(user)
    await expect(runNotificationOutbox()).rejects.toThrow('Chỉ quản trị viên')
    await expect(testNotificationOutbox({ event: 'quote_sent', channel: 'email' })).rejects.toThrow('Chỉ quản trị viên')
  }
  expect(m.tick).not.toHaveBeenCalled(); expect(m.enqueue).not.toHaveBeenCalled()
})
it('derives the test recipient from the authenticated admin', async () => {
  await testNotificationOutbox({ event: 'quote_sent', channel: 'email', recipient: 'attacker' })
  expect(m.enqueue).toHaveBeenCalledWith(expect.objectContaining({ recipient: 'admin', event: 'quote_sent', job: expect.stringMatching(/^test:/) }), outboxSettingsSchema.parse({}), true, 'email')
  expect(m.process).toHaveBeenCalledOnce()
})
it('saves only parsed settings and rejects a stale baseline', async () => {
  const expected = outboxSettingsSchema.parse({}), settings = outboxSettingsSchema.parse({ quote_sent: { email: false } })
  await saveNotificationOutbox({ settings, expected })
  expect(m.writeSettings).toHaveBeenCalledWith([{ section: 'notificationOutbox', expected: { notificationOutbox: null }, patch: { notificationOutbox: settings } }])
  m.readSettings.mockResolvedValue({ notificationOutbox: settings })
  await expect(saveNotificationOutbox({ settings, expected })).rejects.toThrow('đã thay đổi')
})
it('preserves attempts and backoff on manual retry, rejects sent/uncertain/exhausted rows', async () => {
  const base = { id: 'a'.repeat(48), status: 'failed', attempts: 3, nextAttemptAt: '2099-01-01T00:00:00Z' }
  m.findByID.mockResolvedValue(base)
  await retryNotificationOutbox({ id: base.id })
  expect(m.replace).toHaveBeenCalledWith(base, expect.objectContaining({ status: 'pending', attempts: 3, nextAttemptAt: base.nextAttemptAt }))
  for (const change of [{ retryable: false }, { attempts: 5 }, { status: 'sent' }, { status: 'uncertain' }, { status: 'sending' }]) {
    m.findByID.mockResolvedValue({ ...base, ...change })
    await expect(retryNotificationOutbox({ id: base.id })).rejects.toThrow('Không thể gửi lại')
  }
})

afterEach(() => vi.unstubAllEnvs())
it('returns configuration status only after authorizing an admin', async () => {
  vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('RESEND_API_KEY', 'test'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 'studio@example.com'); vi.stubEnv('APP_URL', 'https://studio.example')
  expect((await getNotificationOutbox()).configured.email).toBe(true)
  vi.stubEnv('RESEND_API_KEY', '')
  expect((await getNotificationOutbox()).configured.email).toBe(false)
  m.user.mockResolvedValue({ role: 'customer' }); m.find.mockClear()
  await expect(getNotificationOutbox()).rejects.toThrow('Chỉ quản trị viên')
  expect(m.find).not.toHaveBeenCalled()
})

it('previews every event with illustrative content without enqueueing or contacting a provider', async () => {
  const result = await getNotificationOutbox()
  expect(result.emailPreviews.map(p => p.event)).toEqual([...notificationEvents])
  expect(result.emailPreviews.every(p => p.html.includes('lang="vi"') && p.text.includes('AIS-XEM-TRƯỚC'))).toBe(true)
  expect(m.enqueue).not.toHaveBeenCalled()
  expect(m.process).not.toHaveBeenCalled()
})
