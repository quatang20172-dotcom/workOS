import { eventLabels, type OutboxEntry } from '@/workos/lib/notification-outbox'

export const escapeEmailHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

/** Only server deployment configuration determines the origin of email links. */
export function notificationAppUrl() {
  const value = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.SITE_URL
  if (!value) return ''
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return ''
    return url.origin + url.pathname.replace(/\/$/, '') + '/'
  } catch { return '' }
}

export function notificationEmail(row: OutboxEntry) {
  const title = eventLabels[row.event]
  const base = notificationAppUrl()
  // Never accept an external URL, script scheme or arbitrary path from a stored payload.
  const path = /^#\/app\/(?:bao-gia|don-hang)\/[^\s]+$/.test(row.payload.href) ? row.payload.href : '#/app'
  const href = base ? base + path : ''
  const text = `${row.payload.text}${href ? `\n\nMở AI Studio: ${href}` : ''}\n\nAI Studio · Thông báo tự động, vui lòng không trả lời thư này.`
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="font-family:Arial,sans-serif;line-height:1.6;color:#202020;padding:20px"><main style="max-width:560px;margin:auto"><p>AI Studio</p><h1 style="font-size:24px">${escapeEmailHtml(title)}</h1><p>${escapeEmailHtml(row.payload.text)}</p>${href ? `<p><a href="${escapeEmailHtml(href)}">Mở AI Studio</a></p>` : ''}<p style="font-size:12px">Thông báo tự động, vui lòng không trả lời thư này.</p></main></body></html>`
  return { subject: `AI Studio · ${title} · ${row.payload.code.replace(/[\r\n]/g, ' ')}`, text, html }
}
