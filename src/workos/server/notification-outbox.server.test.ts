import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { acceptanceHash, type AcceptanceSnapshot } from './collections/review-acceptance-policy'
import type { OutboxEntry } from '@/workos/lib/notification-outbox'
import { notificationContent, outboxSettingsSchema } from '@/workos/lib/notification-outbox'
const m = vi.hoisted(() => ({ find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), send: vi.fn(), configuration: vi.fn(), from: vi.fn() }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('./local-backend.server', () => ({ getBackendAdmin: async () => m, isLocalBackendMode: () => false }))
vi.mock('./notification-adapters.server', async importOriginal => ({ ...await importOriginal<typeof import('./notification-adapters.server')>(), sendNotification: m.send, channelConfiguration: m.configuration }))
import { DeliveryFailure } from './notification-adapters.server'
import { enqueueCandidate, processOutbox, reconcileOutbox } from './notification-outbox.server'
const now = Date.parse('2026-12-05T12:00:00Z')
let rows: Map<string, OutboxEntry>, orders: Record<string, unknown>[], settings: ReturnType<typeof outboxSettingsSchema.parse>
const candidate = { event: 'quote_sent' as const, job: 'quote:q', recipient: 'c', payload: notificationContent('quote_sent', 'BG-1', true) }
function database() {
  let op = '', value: OutboxEntry | undefined
  const filters: Record<string, unknown> = {}
  const query = {
    insert: (v: { data: OutboxEntry }) => { op = 'insert'; value = structuredClone(v.data); return query },
    update: (v: { data: OutboxEntry }) => { op = 'update'; value = structuredClone(v.data); return query },
    select: () => query,
    eq: (key: string, v: unknown) => { filters[key] = v; return query },
    maybeSingle: async () => ({ data: rows.has(String(filters.id)) ? { id: filters.id } : null, error: null }),
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise.resolve().then(() => {
      if (op === 'insert' && value) {
        if (rows.has(value.id)) return { error: { message: 'duplicate' } }
        rows.set(value.id, value); return { error: null }
      }
      if (op === 'update' && value) {
        if (JSON.stringify(rows.get(String(filters.id))) !== filters.data) return { data: [], error: null }
        rows.set(value.id, value); return { data: [{ id: value.id }], error: null }
      }
      return { data: [], error: null }
    }).then(resolve, reject),
  }
  return query
}
beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(now); vi.spyOn(Date, 'now').mockReturnValue(now)
  rows = new Map(); orders = []; settings = outboxSettingsSchema.parse({})
  m.from.mockImplementation(database)
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'notification-outbox' ? [...rows.values()].map(r => structuredClone(r)) : collection === 'quotes' ? [{ id: 'q', code: 'BG-1', customer: 'c', status: 'sent', createdAt: new Date(now).toISOString() }] : collection === 'orders' ? orders : [] }))
  m.findGlobal.mockImplementation(async () => ({ notificationOutbox: settings }))
  m.findByID.mockResolvedValue({ id: 'c', active: true, email: 'c@example.com' })
  m.configuration.mockReturnValue(''); m.send.mockResolvedValue({ providerId: 'provider-id' })
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })
it('reconciles events, inserts once and never resets a sent record on replay', async () => {
  await reconcileOutbox(); expect(rows.size).toBe(3)
  await processOutbox()
  expect(m.send).toHaveBeenCalledTimes(2) // ZNS starts disabled.
  await reconcileOutbox(); await processOutbox()
  expect(m.send).toHaveBeenCalledTimes(2)
  expect([...rows.values()].filter(r => r.status === 'sent').every(r => r.attempts === 1)).toBe(true)
})
it('keeps unconfigured email without external delivery or consuming attempts', async () => {
  m.configuration.mockReturnValue('Chưa cấu hình email.')
  await enqueueCandidate(candidate, settings, false, 'email')
  await processOutbox(); await processOutbox()
  expect([...rows.values()][0]).toMatchObject({ status: 'unconfigured', attempts: 0, lastError: 'Chưa cấu hình email.' })
  expect(m.send).not.toHaveBeenCalled()
  m.configuration.mockReturnValue(''); await processOutbox()
  expect([...rows.values()][0].status).toBe('sent')
})
it('retries known failures with exponential backoff and stops at five total attempts', async () => {
  m.send.mockRejectedValue(new DeliveryFailure('Nhà cung cấp từ chối.'))
  await enqueueCandidate(candidate, settings, false, 'email')
  let stamp = now
  for (let attempts = 1; attempts <= 5; attempts++) {
    vi.mocked(Date.now).mockReturnValue(stamp)
    await processOutbox()
    const row = [...rows.values()][0]
    expect(row).toMatchObject({ attempts, status: 'failed' })
    expect(Date.parse(row.nextAttemptAt) - stamp).toBe(60000 * 2 ** (attempts - 1))
    await processOutbox(); expect(m.send).toHaveBeenCalledTimes(attempts)
    stamp = Date.parse(row.nextAttemptAt)
  }
  vi.mocked(Date.now).mockReturnValue(stamp + 86400000); await processOutbox()
  expect(m.send).toHaveBeenCalledTimes(5)
})
it('does not race two workers into duplicate sends', async () => {
  await enqueueCandidate(candidate, settings, false, 'email')
  await Promise.all([processOutbox(), processOutbox()])
  expect(m.send).toHaveBeenCalledTimes(1)
})
it('suppresses stale reminders and newly disabled preferences', async () => {
  await enqueueCandidate({ ...candidate, event: 'deposit_reminder', job: 'order:deleted' }, settings, false, 'email')
  await processOutbox(); expect([...rows.values()][0].status).toBe('canceled')
  await enqueueCandidate(candidate, settings, false, 'email')
  settings.quote_sent.email = false; await processOutbox()
  expect([...rows.values()].find(r => r.event === 'quote_sent')?.status).toBe('disabled')
  expect(m.send).not.toHaveBeenCalled()
})
it('holds ambiguous delivery and interrupted sending for reconciliation', async () => {
  await enqueueCandidate(candidate, settings, false, 'email')
  m.send.mockRejectedValue(new DeliveryFailure('Cần đối soát.', true)); await processOutbox()
  expect([...rows.values()][0].status).toBe('uncertain')
  vi.mocked(Date.now).mockReturnValue(now + 86400000); await processOutbox()
  expect(m.send).toHaveBeenCalledTimes(1)
  const row = [...rows.values()][0]; rows.set(row.id, { ...row, status: 'sending', updatedAt: new Date(now).toISOString() })
  await processOutbox(); expect(rows.get(row.id)?.status).toBe('uncertain')
})

it('does not retry permanent provider rejection on later worker ticks', async () => {
  await enqueueCandidate(candidate, settings, false, 'email')
  m.send.mockRejectedValue(new DeliveryFailure('Miền gửi chưa được xác minh.', false, false))
  await processOutbox()
  expect([...rows.values()][0]).toMatchObject({ status: 'failed', attempts: 1, retryable: false })
  vi.mocked(Date.now).mockReturnValue(now + 3600000)
  await processOutbox()
  expect(m.send).toHaveBeenCalledOnce()
})
it('holds retries after the provider idempotency window rather than risking duplicate mail', async () => {
  await enqueueCandidate(candidate, settings, false, 'email')
  m.send.mockRejectedValue(new DeliveryFailure('Kết nối bị gián đoạn.'))
  await processOutbox()
  vi.mocked(Date.now).mockReturnValue(now + 23 * 3600000)
  await processOutbox()
  expect([...rows.values()][0]).toMatchObject({ status: 'uncertain', attempts: 1 })
  expect(m.send).toHaveBeenCalledOnce()
})

it('enqueues mention recipients from client rounds, excluding foreign, inactive and internal-QC customer mentions', async () => {
  const staff = { id: 'staff', role: 'admin', active: true }
  const customer = { id: 'c', role: 'customer', active: true }
  orders = [{ id: 'o', code: 'AIS-1', customer: 'c', status: 'active' }]
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? orders : collection === 'users' ? [staff, customer, { id: 'inactive', role: 'admin', active: false }] : collection === 'review-rounds' ? [{ id: 'client', order: 'o', stage: 'client' }, { id: 'qc', order: 'o', stage: 'qc' }] : collection === 'review-comments' ? [
    { id: 'public', order: 'o', round: 'client', replies: [{ sentAt: new Date(now).toISOString(), mentions: ['c', 'staff', 'foreign', 'inactive'], text: 'Private annotation text' }] },
    { id: 'internal', order: 'o', round: 'qc', replies: [{ sentAt: new Date(now).toISOString(), mentions: ['c', 'staff'] }] },
  ] : [] }))
  m.findByID.mockImplementation(async ({ id }) => ({ id, active: true }))
  await reconcileOutbox()
  const mentions = [...rows.values()].filter(r => r.event === 'review_mention')
  expect(new Set(mentions.map(r => r.recipient))).toEqual(new Set(['c', 'staff']))
  expect(mentions.filter(r => r.job.startsWith('review:internal')).every(r => r.recipient === 'staff')).toBe(true)
  expect(mentions.filter(r => r.recipient === 'c')).toHaveLength(3)
  expect(JSON.stringify(mentions)).not.toContain('Private annotation text')
  expect(m.send).not.toHaveBeenCalled()
})
it.each([
  ['draft_pending', { draft: false }],
  ['deposit_confirmed', { payment: false }],
] as const)('honors recipient opt-out for %s when enqueueing test mail', async (event, notificationPreferences) => {
  m.findByID.mockResolvedValue({ id: 'c', active: true, email: 'c@example.com', notificationPreferences })
  const optedOut = { ...candidate, event }
  await Promise.all([enqueueCandidate(optedOut, settings, true, 'email'), enqueueCandidate(optedOut, settings, true, 'email')])
  await processOutbox()
  expect(rows.size).toBe(1)
  expect([...rows.values()][0]).toMatchObject({ status: 'disabled', attempts: 0 })
  expect(m.send).not.toHaveBeenCalled()
})
it('checks recipient preferences again after enqueue and before sending', async () => {
  await enqueueCandidate({ ...candidate, event: 'draft_pending' }, settings, true, 'email')
  expect([...rows.values()][0].status).toBe('pending')
  m.findByID.mockResolvedValue({ id: 'c', active: true, email: 'c@example.com', notificationPreferences: { draft: false } })
  await processOutbox()
  expect([...rows.values()][0]).toMatchObject({ status: 'disabled', attempts: 0 })
  expect(m.send).not.toHaveBeenCalled()
})


it('enqueues Đã nghiệm thu once per channel, only after the round is approved', async () => {
  const approvedAt = new Date(now).toISOString()
  const acceptance: AcceptanceSnapshot = {
    schemaVersion: 2, nonce: 'd248825c-3057-42d6-b663-d8571ba38842', orderId: 'o', orderCode: 'AIS-1', roundId: 'r', roundNumber: 1,
    decision: 'approved', approver: { source: 'account' }, customer: { name: 'Private name', accountId: 'c', brand: '' },
    studio: { name: 'AI Studio', taxId: null }, approvedAt, timeZone: 'Asia/Ho_Chi_Minh', note: '', scope: '', deliverables: [], ipHash: null,
  }
  const round = { id: 'r', order: 'o', stage: 'client', version: 1, status: 'pending', decidedBy: 'c', acceptance, acceptanceHash: acceptanceHash(acceptance) }
  orders = [{ id: 'o', code: 'AIS-1', customer: 'c', status: 'active' }]
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? orders : collection === 'review-rounds' ? [round] : [] }))
  await reconcileOutbox()
  expect(rows.size).toBe(0)
  round.status = 'changes_requested'
  await reconcileOutbox()
  expect(rows.size).toBe(0)
  round.status = 'approved'
  await reconcileOutbox()
  const first = [...rows.values()]
  await Promise.all([reconcileOutbox(), reconcileOutbox()])
  expect([...rows.values()]).toEqual(first)
  expect(first.map(row => row.channel).sort()).toEqual(['email', 'in_app', 'zns'])
  for (const row of first) expect(row).toMatchObject({ event: 'order_accepted', job: 'round:r', recipient: 'c' })
  expect(JSON.stringify(first)).not.toContain(acceptance.customer.name)
  expect(JSON.stringify(first)).not.toContain(round.acceptanceHash)
})
