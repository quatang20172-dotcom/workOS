import { reviewMentionCandidates } from './collections/review-mention-policy'
import { reconcileWorkflowAutomations } from './collections/workflow-automation.server'
import { workflowNotificationCandidates } from './collections/workflow-notification-policy'
import { getPayloadClient } from '@/workos/lib/payload'
import { getBackendAdmin, isLocalBackendMode } from './local-backend.server'
import { notificationChannels, outboxSettingsSchema, type OutboxEntry, type OutboxSettings } from '@/workos/lib/notification-outbox'
import { notificationCandidates, outboxKey, preferenceAllows, retryDelay, MAX_ATTEMPTS, type NotificationCandidate } from './collections/notification-outbox-policy'
import { channelConfiguration, DeliveryFailure, sendNotification } from './notification-adapters.server'

const collection = 'notification-outbox'
// Serialize the filesystem backend; production claims use an atomic JSON equality predicate.
let localQueue: Promise<unknown> = Promise.resolve()
export function serializeOutbox<T>(work: () => Promise<T>): Promise<T> {
  const next = localQueue.then(work, work)
  localQueue = next.catch(() => undefined)
  return next
}
async function readSources() {
  const payload = await getPayloadClient()
  const rows = async (slug: string) => (await payload.find({ collection: slug, overrideAccess: true, depth: 0, limit: 0 })).docs
  const [quotes, orders, rounds] = await Promise.all([rows('quotes'), rows('orders'), rows('review-rounds')])
  const [workflows, users, comments] = await Promise.all([rows('workflows'), rows('users'), rows('review-comments')])
  const now = Date.now()
  return [...reviewMentionCandidates(comments, orders, rounds, users), ...notificationCandidates(quotes, orders, rounds, now), ...workflowNotificationCandidates(await reconcileWorkflowAutomations(workflows, orders, users, now), orders, users, now)]
}
export async function outboxSettings(): Promise<OutboxSettings> {
  const global = await (await getPayloadClient()).findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 })
  return outboxSettingsSchema.parse(global.notificationOutbox ?? {})
}
export function planOutboxEntry(candidate: NotificationCandidate, settings: OutboxSettings, preferences: Parameters<typeof preferenceAllows>[1], channel: OutboxEntry['channel'], test = false): OutboxEntry {
  const id = outboxKey(candidate.event, candidate.job, candidate.recipient, channel)
  const rule = settings[candidate.event]
  const enabled = rule[channel] && preferenceAllows(candidate.event, preferences)
  const now = new Date().toISOString()
  const row: OutboxEntry = { id, ...candidate, channel, test, status: enabled ? 'pending' : 'disabled', attempts: 0, lastError: enabled ? '' : 'Sự kiện hoặc kênh đã tắt.', nextAttemptAt: now, createdAt: now, updatedAt: now }
  const missing = enabled && channelConfiguration(row, settings)
  if (missing) { row.status = 'unconfigured'; row.lastError = missing }
  return row
}
export async function enqueueCandidate(candidate: NotificationCandidate, settings: OutboxSettings, test = false, onlyChannel?: OutboxEntry['channel']) {
  const payload = await getPayloadClient()
  const profile = await payload.findByID({ collection: 'users', id: candidate.recipient, overrideAccess: true, depth: 0 }).catch(error => { if (error?.status === 404) return null; throw error })
  if (!profile || profile.active === false) return
  const db = await getBackendAdmin()
  for (const channel of onlyChannel ? [onlyChannel] : notificationChannels) {
    const row = planOutboxEntry(candidate, settings, profile.notificationPreferences, channel, test)
    const { id, updatedAt: now } = row
    // INSERT, never upsert: replay must not reset attempts or overwrite a sent record.
    const { error } = await db.from('app_docs').insert({ collection, id, data: row, updated_at: now })
    if (error) {
      const existing = await db.from('app_docs').select('id').eq('collection', collection).eq('id', id).maybeSingle()
      if (existing.error || !existing.data) throw new Error('Không lưu được hàng đợi thông báo.')
    }
  }
}
export async function reconcileOutbox() {
  const settings = await outboxSettings()
  for (const candidate of await readSources()) await enqueueCandidate(candidate, settings)
}
export async function replaceOutbox(expected: OutboxEntry, next: OutboxEntry): Promise<boolean> {
  const db = await getBackendAdmin()
  if (isLocalBackendMode()) {
    const payload = await getPayloadClient()
    const current = await payload.findByID({ collection, id: expected.id, overrideAccess: true, depth: 0 })
    if (JSON.stringify(current) !== JSON.stringify(expected)) return false
    const { error } = await db.from('app_docs').upsert({ collection, id: expected.id, data: next, updated_at: next.updatedAt })
    if (error) throw new Error('Không cập nhật được hàng đợi thông báo.')
    return true
  }
  const { data, error } = await db.from('app_docs').update({ data: next, updated_at: next.updatedAt }).eq('collection', collection).eq('id', expected.id).eq('data', JSON.stringify(expected)).select('id')
  if (error) throw new Error('Không cập nhật được hàng đợi thông báo.')
  return Boolean(data?.length)
}
export async function processOutbox() {
  const payload = await getPayloadClient(), settings = await outboxSettings()
  const active = new Set((await readSources()).map(c => JSON.stringify([c.event, c.job, c.recipient])))
  const rows = (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0, sort: 'nextAttemptAt' })).docs as OutboxEntry[]
  let processed = 0
  for (const row of rows) {
    const now = Date.now()
    if (row.status === 'sending') {
      if (now - Date.parse(row.updatedAt) > 5 * 60000) await replaceOutbox(row, { ...row, status: 'uncertain', lastError: 'Tiến trình gửi bị gián đoạn; cần đối soát.', updatedAt: new Date().toISOString() })
      continue
    }
    if (row.retryable === false || processed >= 20 || !['pending', 'failed', 'unconfigured'].includes(row.status) || row.attempts >= MAX_ATTEMPTS || Date.parse(row.nextAttemptAt) > now) continue
    const stamp = new Date(now).toISOString()
    if (!row.test && !active.has(JSON.stringify([row.event, row.job, row.recipient]))) {
      await replaceOutbox(row, { ...row, status: 'canceled', lastError: 'Sự kiện không còn cần xử lý.', updatedAt: stamp }); continue
    }
    const profile = await payload.findByID({ collection: 'users', id: row.recipient, overrideAccess: true, depth: 0 }).catch(() => null)
    if (!profile || profile.active === false || !settings[row.event][row.channel] || !preferenceAllows(row.event, profile.notificationPreferences)) {
      await replaceOutbox(row, { ...row, status: 'disabled', lastError: 'Người nhận hoặc kênh đã tắt.', updatedAt: stamp }); continue
    }
    const missing = channelConfiguration(row, settings)
    if (missing) {
      if (row.status !== 'unconfigured' || row.lastError !== missing) await replaceOutbox(row, { ...row, status: 'unconfigured', lastError: missing, updatedAt: stamp })
      continue
    }
    // Resend retains idempotency keys for 24 hours. Leave a safety margin and
    // never replay an ambiguous email after a long worker outage.
    if (row.channel === 'email' && row.attempts > 0 && (!Number.isFinite(Date.parse(row.firstAttemptAt ?? row.createdAt)) || now - Date.parse(row.firstAttemptAt ?? row.createdAt) >= 23 * 3600000)) {
      await replaceOutbox(row, { ...row, status: 'uncertain', lastError: 'Đã quá cửa sổ chống trùng email; cần đối soát Resend trước khi gửi lại.', updatedAt: stamp })
      continue
    }
    const sending: OutboxEntry = { ...row, firstAttemptAt: row.firstAttemptAt ?? stamp, status: 'sending', attempts: row.attempts + 1, updatedAt: stamp }
    if (!await replaceOutbox(row, sending)) continue
    processed++
    let next: OutboxEntry
    try {
      const result = await sendNotification(sending, profile, settings)
      next = { ...sending, ...result, status: 'sent', lastError: '', updatedAt: new Date().toISOString() }
    } catch (error) {
      next = { ...sending, retryable: !(error instanceof DeliveryFailure) || error.retryable, status: error instanceof DeliveryFailure && error.uncertain ? 'uncertain' : 'failed', lastError: error instanceof DeliveryFailure ? error.message : 'Không gửi được thông báo.', nextAttemptAt: new Date(now + retryDelay(sending.attempts)).toISOString(), updatedAt: new Date().toISOString() }
    }
    await replaceOutbox(sending, next)
  }
  return { processed }
}
export async function tickOutbox() { return serializeOutbox(async () => { await reconcileOutbox(); return processOutbox() }) }
