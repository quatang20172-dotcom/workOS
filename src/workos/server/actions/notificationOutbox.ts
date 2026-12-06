import { readStudioSettingsRaw, writeStudioSettings } from '../collections/settings-cas.server'
import { settingsFieldMutation } from '../collections/settings-cas'
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { notificationChannels, notificationEvents, outboxSettingsSchema, notificationContent, type OutboxEntry } from '@/workos/lib/notification-outbox'
import { APIError } from '../payload-lite'
import { enqueueCandidate, outboxSettings, processOutbox, replaceOutbox, serializeOutbox, tickOutbox } from '../notification-outbox.server'
import { notificationAppUrl, notificationEmail } from '../notification-email.server'
import { MAX_ATTEMPTS } from '../collections/notification-outbox-policy'

async function admin() {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.role !== 'admin') throw new APIError('Chỉ quản trị viên được quản lý hàng đợi thông báo.', 403)
  return user
}
export async function getNotificationOutbox() {
  await admin()
  const payload = await getPayloadClient()
  const emailPreviews = notificationEvents.map(event => ({ event, ...notificationEmail({ event, payload: notificationContent(event, 'AIS-XEM-TRƯỚC', event === 'quote_sent') } as unknown as OutboxEntry) }))
  return { emailPreviews, settings: await outboxSettings(), rows: (await payload.find({ collection: 'notification-outbox', overrideAccess: true, depth: 0, limit: 0, sort: '-createdAt' })).docs as OutboxEntry[], configured: { email: process.env.NOTIFICATION_EMAIL_PROVIDER === 'resend' && Boolean(process.env.RESEND_API_KEY?.trim() && process.env.NOTIFICATION_EMAIL_FROM?.trim() && notificationAppUrl()), zns: process.env.ZBS_OA_APPROVED === 'true' && Boolean(process.env.ZBS_ACCESS_TOKEN?.trim()) } }
}
export async function saveNotificationOutbox(input: unknown) {
  await admin()
  const value = z.object({ settings: outboxSettingsSchema, expected: outboxSettingsSchema }).parse(input)
  return serializeOutbox(async () => {
    const raw = await readStudioSettingsRaw()
    const current = outboxSettingsSchema.parse(raw.notificationOutbox ?? {})
    if (JSON.stringify(current) !== JSON.stringify(value.expected)) throw new APIError('Cài đặt đã thay đổi. Hãy tải lại.', 409)
    await writeStudioSettings([settingsFieldMutation(raw, 'notificationOutbox', value.settings)])
    return { ok: true }
  })
}
export async function runNotificationOutbox() { await admin(); return tickOutbox() }
export async function retryNotificationOutbox(input: unknown) {
  await admin()
  const { id } = z.object({ id: z.string().regex(/^[a-f0-9]{48}$/) }).parse(input)
  return serializeOutbox(async () => {
    const payload = await getPayloadClient()
    const row = await payload.findByID({ collection: 'notification-outbox', id, overrideAccess: true, depth: 0 }) as OutboxEntry
    if (row.retryable === false || !['failed', 'unconfigured', 'disabled'].includes(row.status) || row.attempts >= MAX_ATTEMPTS) throw new APIError('Không thể gửi lại: đã hết lượt hoặc cần đối soát.', 409)
    const now = new Date().toISOString()
    // Manual retries preserve the global cap and the scheduled backoff.
    if (!await replaceOutbox(row, { ...row, status: 'pending', lastError: '', updatedAt: now })) throw new APIError('Thông báo đã thay đổi. Hãy tải lại.', 409)
    return processOutbox()
  })
}
export async function testNotificationOutbox(input: unknown) {
  const user = await admin()
  const value = z.object({ event: z.enum(notificationEvents), channel: z.enum(notificationChannels) }).parse(input)
  return serializeOutbox(async () => {
    await enqueueCandidate({ event: value.event, job: `test:${crypto.randomUUID()}`, recipient: user.id, payload: notificationContent(value.event, 'THỬ-NGHIỆM', value.event === 'quote_sent') }, await outboxSettings(), true, value.channel)
    return processOutbox()
  })
}
