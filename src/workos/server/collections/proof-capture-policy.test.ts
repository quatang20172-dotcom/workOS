import { expect, it } from 'vitest'
import { CaptureLimiter, captureLabel, checkedCaptureImage, checkedCaptureUrl, firecrawlScreenshotBody, imageSize } from './proof-capture-policy'

function png(width: number, height: number) {
  const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer); v.setUint32(16, width); v.setUint32(20, height); return b
}
it('accepts public http(s) pages and blocks internal hosts, credentials, odd ports and schemes (SSRF)', () => {
  expect(checkedCaptureUrl('https://example.com/a?b=1#top').href).toBe('https://example.com/a?b=1')
  expect(checkedCaptureUrl('http://shop.example.vn').hostname).toBe('shop.example.vn')
  for (const bad of ['ftp://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'http://localhost:3000', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://169.254.169.254/latest/meta-data', 'http://192.168.1.1', 'http://[::1]/', 'http://2130706433/', 'http://0x7f000001/', 'https://db.internal/x', 'https://router.local', 'https://user:pass@example.com', 'https://example.com:8080/', 'http://metadata/', '', 'x'.repeat(3000)])
    expect(() => checkedCaptureUrl(bad), bad).toThrow()
})
it('reads PNG, JPEG and WebP sizes from headers and rejects non-images or absurd sizes', () => {
  expect(imageSize(png(1280, 9000))).toEqual({ width: 1280, height: 9000, mime: 'image/png' })
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x03, 0x20, 0x01, 0x68, 3, 0, 0, 0, 0])
  expect(imageSize(jpeg)).toEqual({ width: 360, height: 800, mime: 'image/jpeg' })
  const webp = new Uint8Array(32); webp.set([...'RIFF'].map(c => c.charCodeAt(0)), 0); webp.set([...'WEBPVP8X'].map(c => c.charCodeAt(0)), 8); webp.set([0xff, 0x02, 0, 0x1f, 0x03, 0], 24)
  expect(imageSize(webp)).toEqual({ width: 768, height: 800, mime: 'image/webp' })
  expect(checkedCaptureImage(png(1280, 9000))).toMatchObject({ width: 1280 })
  expect(() => checkedCaptureImage(new TextEncoder().encode('<svg onload=alert(1)>'))).toThrow()
  expect(() => checkedCaptureImage(png(50, 50))).toThrow()
  expect(() => checkedCaptureImage(png(1280, 90000))).toThrow()
})
it('limits captures in a sliding window and labels captures by host and device', () => {
  const limiter = new CaptureLimiter(2, 1000)
  expect(limiter.take('o', 0).allowed).toBe(true)
  expect(limiter.take('o', 10).allowed).toBe(true)
  expect(limiter.take('o', 20)).toMatchObject({ allowed: false })
  expect(limiter.take('o', 1500).allowed).toBe(true)
  expect(captureLabel(new URL('https://example.com/pricing'), 'mobile')).toBe('Chụp trang · example.com/pricing · Mobile')
  expect(firecrawlScreenshotBody('https://example.com', 'tablet')).toMatchObject({ formats: [{ type: 'screenshot', fullPage: true, viewport: { width: 768 } }], mobile: false })
})
