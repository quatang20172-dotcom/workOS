import { afterEach, expect, it, vi } from 'vitest'
const tick = vi.hoisted(() => vi.fn().mockResolvedValue({ processed: 2 }))
vi.mock('./notification-outbox.server', () => ({ tickOutbox: tick }))
import { handleNotificationOutboxJob } from './notification-outbox-job.server'
afterEach(() => { vi.unstubAllEnvs(); tick.mockClear() })
it('requires a configured server secret and exact bearer authorization', async () => {
  vi.stubEnv('NOTIFICATION_JOB_SECRET', '')
  expect((await handleNotificationOutboxJob(new Request('https://studio.example/api/jobs/notification-outbox'))).status).toBe(503)
  vi.stubEnv('NOTIFICATION_JOB_SECRET', 'test-secret')
  expect((await handleNotificationOutboxJob(new Request('https://studio.example/api/jobs/notification-outbox', { headers: { authorization: 'Bearer wrong' } }))).status).toBe(401)
  expect(tick).not.toHaveBeenCalled()
  const response = await handleNotificationOutboxJob(new Request('https://studio.example/api/jobs/notification-outbox', { headers: { authorization: 'Bearer test-secret' } }))
  expect(response.status).toBe(200); expect(await response.json()).toEqual({ processed: 2 })
})
