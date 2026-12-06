import { describe, expect, it } from 'vitest'
import { MAX_ATTEMPTS, notificationCandidates, outboxKey, preferenceAllows, retryDelay } from './notification-outbox-policy'
import { notificationContent, notificationEvents, outboxSettingsSchema } from '@/workos/lib/notification-outbox'
const now = Date.parse('2026-12-05T12:00:00Z')
const source = { id: 'o', code: 'AIS-1', customer: 'customer', status: 'active', createdAt: new Date(now - 86400000).toISOString(), version: 2, jobState: 'client_review' }
const round = { id: 'r', order: 'o', version: 2, stage: 'client', status: 'pending', createdAt: new Date(now - 48 * 3600000).toISOString() }
describe('notification event projection', () => {
  it('enqueues all six business events at their time boundaries', () => {
    const rows = notificationCandidates([{ ...source, status: 'sent' }], [source, { ...source, id: 'deposit', status: 'awaiting_deposit' }, { ...source, id: 'done', status: 'completed' }, { ...source, id: 'final', status: 'awaiting_final' }], [round], now)
    expect(new Set(rows.map(r => r.event))).toEqual(new Set(notificationEvents.filter(event => !event.startsWith('workflow_') && !['deposit_confirmed', 'revision_requested', 'review_mention', 'order_accepted'].includes(event))))
    expect(rows.find(r => r.event === 'draft_pending')?.job).toBe('round:r')
  })
  it('does not remind early, notify canceled orders or old/decided/internal rounds', () => {
    expect(notificationCandidates([], [{ ...source, status: 'awaiting_deposit', createdAt: new Date(now - 86400000 + 1).toISOString() }], [], now)).toEqual([])
    expect(notificationCandidates([], [{ ...source, status: 'canceled' }], [round], now)).toEqual([])
    for (const changed of [{ version: 1 }, { status: 'approved' }, { stage: 'internal_qc' }]) expect(notificationCandidates([], [source], [{ ...round, ...changed }], now)).toEqual([])
    expect(notificationCandidates([], [source], [{ ...round, createdAt: new Date(now - 48 * 3600000 + 1).toISOString() }], now).map(r => r.event)).toEqual(['draft_pending'])
  })
  it('uses stable event/job/recipient/channel identities across retry, separates versions', () => {
    const key = outboxKey('draft_pending', 'round:r', 'c', 'email')
    expect(outboxKey('draft_pending', 'round:r', 'c', 'email')).toBe(key)
    expect(outboxKey('draft_pending', 'round:r2', 'c', 'email')).not.toBe(key)
    expect(outboxKey('draft_pending', 'round:r', 'c', 'zns')).not.toBe(key)
    expect(outboxKey('draft_pending', 'round:r', 'other', 'email')).not.toBe(key)
    expect(key).toMatch(/^[a-f0-9]{48}$/)
  })
  it('backs off exponentially and keeps ZNS disabled by default', () => {
    expect(MAX_ATTEMPTS).toBe(5)
    expect([1, 2, 3, 4, 5].map(retryDelay)).toEqual([60000, 120000, 240000, 480000, 960000])
    const settings = outboxSettingsSchema.parse({})
    for (const event of notificationEvents) expect(settings[event]).toEqual({ in_app: true, email: true, zns: false, templateId: '' })
    expect(preferenceAllows('approval_reminder', { draft: false })).toBe(false)
    expect(preferenceAllows('deposit_reminder', { payment: false })).toBe(false)
  })
  it('renders Vietnamese content and an encoded customer link', () => {
    for (const event of notificationEvents) {
      const content = notificationContent(event, 'AIS/1', event === 'quote_sent')
      expect(content.text).toMatch(/Báo giá|Đơn|đơn/)
      expect(content.href).toContain('AIS%2F1')
      expect(content.templateData.message).toBe(content.text)
    }
  })
})

it('projects paid deposits and current customer revision requests without duplicates or internal QC leaks', () => {
  const rows = notificationCandidates([], [{ ...source, paid: 50, jobState: 'revision_requested' }], [{ ...round, status: 'changes_requested' }], now)
  expect(rows.map(r => r.event)).toEqual(['deposit_confirmed', 'revision_requested'])
  expect(rows[1].job).toBe('round:r')
  expect(notificationCandidates([], [{ ...source, paid: 50, status: 'awaiting_deposit' }], [], now).some(r => r.event === 'deposit_confirmed')).toBe(false)
  expect(notificationCandidates([], [{ ...source, jobState: 'revision_requested' }], [{ ...round, stage: 'internal_qc', status: 'changes_requested' }], now)).toEqual([])
})
