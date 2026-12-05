import { timingSafeEqual } from 'node:crypto'
import { tickOutbox } from './notification-outbox.server'
export async function handleNotificationOutboxJob(request: Request) {
  const secret = process.env.NOTIFICATION_JOB_SECRET?.trim()
  if (!secret) return Response.json({ error: 'Chưa cấu hình tác vụ thông báo.' }, { status: 503 })
  const expected = Buffer.from(`Bearer ${secret}`), actual = Buffer.from(request.headers.get('authorization') ?? '')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return Response.json({ error: 'Không được phép.' }, { status: 401 })
  try { return Response.json(await tickOutbox()) }
  catch { return Response.json({ error: 'Không xử lý được hàng đợi thông báo.' }, { status: 500 }) }
}
