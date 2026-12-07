import { APIError } from '../payload-lite'
import { isPublicRuntimeIp } from '../ai/runtime-network.server'
import { proofWidths, type ProofPreset } from '@/workos/lib/proof-annotation'

export const CAPTURE_MAX_BYTES = 10_000_000
export const captureMimeTypes = ['image/png', 'image/jpeg', 'image/webp'] as const
export const presetNames: Record<ProofPreset, string> = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' }

/** Syntactic SSRF guard for a page the studio fetches: http(s) only, no credentials, default ports,
 *  no localhost / internal suffixes / private or literal-IPv6 hosts. DNS is checked separately before fetching. */
export function checkedCaptureUrl(value: unknown): URL {
  const fail = (message = 'URL trang không hợp lệ. Dùng địa chỉ http(s) công khai.') => { throw new APIError(message, 400) }
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) fail()
  let url: URL
  try { url = new URL(String(value).trim()) } catch { return fail() }
  if (!['http:', 'https:'].includes(url.protocol)) fail('Chỉ chụp được trang http hoặc https.')
  if (url.username || url.password) fail('URL không được chứa tên đăng nhập hoặc mật khẩu.')
  if (url.port && !['80', '443'].includes(url.port)) fail('Chỉ chụp trang dùng cổng web chuẩn (80/443).')
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!host || host === 'localhost' || !host.includes('.') || /(?:\.local|\.internal|\.localhost|\.lan|\.home|\.intranet|\.corp|\.arpa)$/.test(host) || host.startsWith('[') || host.includes(':')) fail('Không chụp được địa chỉ nội bộ. Dùng trang web công khai.')
  if (/^[\d.]+$/.test(host) && !isPublicRuntimeIp(host)) fail('Không chụp được địa chỉ nội bộ. Dùng trang web công khai.')
  if (/^0x|^\d+$/.test(host)) fail('Không chụp được địa chỉ nội bộ. Dùng trang web công khai.')
  url.hash = ''
  return url
}

/** Width/height of a PNG, JPEG or WebP without decoding it. */
export function imageSize(bytes: Uint8Array): { width: number; height: number; mime: (typeof captureMimeTypes)[number] } | undefined {
  const b = bytes
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    return { width: v.getUint32(16), height: v.getUint32(20), mime: 'image/png' }
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const marker = b[i + 1]
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
      const len = (b[i + 2] << 8) + b[i + 3]
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) return { height: (b[i + 5] << 8) + b[i + 6], width: (b[i + 7] << 8) + b[i + 8], mime: 'image/jpeg' }
      i += 2 + len
    }
    return undefined
  }
  if (b.length > 30 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') {
    const kind = String.fromCharCode(...b.slice(12, 16))
    if (kind === 'VP8X') return { width: 1 + (b[24] | b[25] << 8 | b[26] << 16), height: 1 + (b[27] | b[28] << 8 | b[29] << 16), mime: 'image/webp' }
    if (kind === 'VP8 ') return { width: (b[26] | b[27] << 8) & 0x3fff, height: (b[28] | b[29] << 8) & 0x3fff, mime: 'image/webp' }
    if (kind === 'VP8L') { const n = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24; return { width: (n & 0x3fff) + 1, height: ((n >> 14) & 0x3fff) + 1, mime: 'image/webp' } }
  }
  return undefined
}

/** A full-page screenshot must be a real image at a sane size. */
export function checkedCaptureImage(bytes: Uint8Array) {
  if (!bytes.byteLength || bytes.byteLength > CAPTURE_MAX_BYTES) throw new APIError('Ảnh chụp phải nhỏ hơn 10 MB.', 413)
  const size = imageSize(bytes)
  if (!size || size.width < 100 || size.height < 100 || size.width > 4000 || size.height > 60000) throw new APIError('Ảnh chụp không hợp lệ (PNG/JPEG/WebP, rộng 100–4000 px).', 400)
  return size
}

export function captureLabel(url: URL, preset: ProofPreset) {
  const where = `${url.hostname}${url.pathname === '/' ? '' : url.pathname}`
  return `Chụp trang · ${where.length > 90 ? `${where.slice(0, 89)}…` : where} · ${presetNames[preset]}`
}

/** Sliding-window limiter; captures cost external credits, so keys are per order and global. */
export class CaptureLimiter {
  private hits = new Map<string, number[]>()
  constructor(private limit: number, private windowMs: number, private maxKeys = 5000) {}
  take(key: string, now = Date.now()) {
    const recent = (this.hits.get(key) ?? []).filter(t => now - t < this.windowMs)
    if (recent.length >= this.limit) { this.hits.set(key, recent); return { allowed: false, retryAfter: Math.ceil((this.windowMs - (now - recent[0])) / 1000) } }
    if (!this.hits.has(key) && this.hits.size >= this.maxKeys) for (const [k, v] of this.hits) if (!v.some(t => now - t < this.windowMs)) this.hits.delete(k)
    recent.push(now); this.hits.set(key, recent)
    return { allowed: true, retryAfter: 0 }
  }
}

export function firecrawlScreenshotBody(url: string, preset: ProofPreset) {
  return {
    url, onlyMainContent: false, mobile: preset === 'mobile', waitFor: 1500, timeout: 45000, blockAds: true,
    formats: [{ type: 'screenshot', fullPage: true, quality: 85, viewport: { width: proofWidths[preset], height: preset === 'mobile' ? 780 : preset === 'tablet' ? 1024 : 900 } }],
  }
}
