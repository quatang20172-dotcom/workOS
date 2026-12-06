import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notificationContent, notificationEvents, type OutboxEntry } from '@/workos/lib/notification-outbox'
import { escapeEmailHtml, notificationAppUrl, notificationEmail } from './notification-email.server'

beforeEach(() => { vi.stubEnv('APP_URL', 'https://studio.example'); vi.stubEnv('RENDER_EXTERNAL_URL', ''); vi.stubEnv('SITE_URL', '') })
afterEach(() => vi.unstubAllEnvs())
const row = (event: OutboxEntry['event']): OutboxEntry => ({ event, payload: notificationContent(event, 'AIS-1', event === 'quote_sent') }) as unknown as OutboxEntry
it.each(notificationEvents)('renders Vietnamese HTML and plain text with an app link for %s', event => {
  const result = notificationEmail(row(event))
  expect(result.html).toContain('lang="vi"')
  expect(result.html).toContain('https://studio.example/#/app/')
  expect(result.text).toContain('https://studio.example/#/app/')
  expect(result.text).toContain('AIS-1')
  expect(result.subject).toContain('AI Studio')
  expect(result.text).toContain('Bạn có thể tắt nhóm thông báo')
  expect(result.html).toContain('Quản lý tùy chọn nhận tin')
  expect(result.html).toContain('https://studio.example/#/app/tai-khoan/ho-so')
})
it('escapes all user supplied HTML and rejects external payload links', () => {
  const entry = row('quote_sent')
  entry.payload.text = '<img src=x onerror="alert(1)"> & \'hello\''
  entry.payload.code = 'AIS\r\nBcc: other@example.com'
  entry.payload.href = 'javascript:alert(1)'
  const result = notificationEmail(entry)
  expect(result.html).not.toContain('<img')
  expect(result.html).not.toContain('javascript:')
  expect(result.html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;hello&#39;')
  expect(result.text).toContain(entry.payload.text)
  expect(result.subject).not.toMatch(/[\r\n]/)
  expect(escapeEmailHtml('<>&"\'')).toBe('&lt;&gt;&amp;&quot;&#39;')
})
it('uses only deployment URL configuration, including the Render default', () => {
  vi.stubEnv('APP_URL', ''); vi.stubEnv('RENDER_EXTERNAL_URL', 'https://studio.onrender.com')
  expect(notificationAppUrl()).toBe('https://studio.onrender.com/')
  vi.stubEnv('APP_URL', 'javascript:alert(1)')
  expect(notificationAppUrl()).toBe('')
  vi.stubEnv('APP_URL', 'https://name:password@example.com')
  expect(notificationAppUrl()).toBe('')
})
