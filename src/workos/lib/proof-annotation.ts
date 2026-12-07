export type ProofPreset = 'desktop' | 'tablet' | 'mobile'
export const proofWidths: Record<ProofPreset, number> = { desktop: 1280, tablet: 768, mobile: 360 }
export type ProofContext = {
  shape?: ProofShape
  pageUrl?: string
  preset: ProofPreset
  viewportWidth: number
  scrollY: number
  attachment?: string
  /** Set when the mark sits on a server-captured full-page screenshot: scrollY is then derived from y × imageHeight. */
  fullPage?: boolean
  imageHeight?: number
}
/** Metadata a captured full-page screenshot asset carries. */
export type PageCapture = { pageUrl: string; preset: ProofPreset; viewportWidth: number; width: number; height: number; method?: 'firecrawl' | 'upload'; capturedAt?: string }
/** Full-page y in CSS px of the captured page for a % position on the screenshot. */
export const capturePageY = (yPercent: number, imageHeight: number, imageWidth: number, viewportWidth: number) =>
  Math.max(0, Math.min(1000000, Math.round(percent(yPercent) / 100 * imageHeight * (imageWidth > 0 ? viewportWidth / imageWidth : 1))))
export function captureContext(capture: PageCapture, y: number): ProofContext {
  return { pageUrl: capture.pageUrl, preset: capture.preset, viewportWidth: proofWidths[capture.preset], scrollY: capturePageY(y, capture.height, capture.width, proofWidths[capture.preset]), fullPage: true, imageHeight: Math.round(capture.height) }
}
/** A video mark shows from its second until endSec, or for ±0.75 s around a single frame. */
export function visibleAtTime(mark: { timeSec?: number; endSec?: number }, time: number) {
  if (mark.timeSec === undefined) return false
  return mark.endSec !== undefined && mark.endSec > mark.timeSec ? time >= mark.timeSec - 0.05 && time <= mark.endSec : Math.abs(time - mark.timeSec) <= 0.75
}
export const percent = (n: number) => Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0
// The rendered rectangle includes CSS/browser zoom, so percentages stay image-relative.
export function proofPoint(client: { x: number; y: number }, rect: { left: number; top: number; width: number; height: number }) {
  return { x: percent((client.x - rect.left) / rect.width * 100), y: percent((client.y - rect.top) / rect.height * 100) }
}
export function proofBox(a: { x: number; y: number }, b: { x: number; y: number }) {
  const x = Math.min(percent(a.x), percent(b.x)), y = Math.min(percent(a.y), percent(b.y))
  return { x, y, width: Math.abs(percent(a.x) - percent(b.x)), height: Math.abs(percent(a.y) - percent(b.y)) }
}
export function proofUrl(value: string): string | undefined {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined } catch { return undefined }
}
/** Page URLs reviewers may name: http(s), no credentials. Host safety is checked server-side before any fetch. */
export function proofPageUrl(value: string): string | undefined {
  try { const url = new URL(value.trim()); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.hostname.includes('.') ? url.href : undefined } catch { return undefined }
}
export function proofFallback(state: 'loading' | 'loaded' | 'error', requested: boolean) { return requested || state === 'error' }
export const matchesThreadFilter = (status: string | undefined, filter: 'all' | 'open' | 'resolved') => filter === 'all' || (filter === 'resolved' ? status === 'resolved' : status !== 'resolved')
export const canChangeClientThread = (before: string, after: string) => (after === 'resolved' && before !== 'resolved') || (before === 'resolved' && after === 'open') || (before === 'confirming' && after === 'open')
export function revisionAnnotations<T extends { text: string; region?: { x: number; y: number; width: number; height: number } }>(items: T[]) {
  return items.filter(a => a.text.trim()).map(a => ({ ...a, text: a.text.trim(), region: a.region ? { width: a.region.width, height: a.region.height } : undefined }))
}

export const proofColors = ['#2563eb', '#dc2626', '#15803d', '#9333ea', '#b45309'] as const
export type ProofShape = {
  tool: 'arrow' | 'pen' | 'text' | 'highlight' | 'rect'
  color: string
  stroke: number
  points: { x: number; y: number }[]
  label?: string
}
export function validProofShape(value: unknown): value is ProofShape {
  if (!value || typeof value !== 'object') return false
  const s = value as ProofShape
  return ['arrow', 'pen', 'text', 'highlight', 'rect'].includes(s.tool)
    && proofColors.some(c => c === s.color) && [1, 2, 4, 8].includes(s.stroke)
    && Array.isArray(s.points) && s.points.length >= (s.tool === 'text' ? 1 : 2) && s.points.length <= 500
    && s.points.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100)
    && (s.tool !== 'text' || (typeof s.label === 'string' && s.label.trim().length > 0 && s.label.length <= 200))
}
// Quadratic midpoints smooth sampled pointer input; no raw SVG is persisted.
export function proofPath(points: ProofShape['points']) {
  if (!points.length) return ''
  const n = (v: number) => Number(percent(v).toFixed(3))
  let d = `M ${n(points[0].x)} ${n(points[0].y)}`
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1]
    d += ` Q ${n(a.x)} ${n(a.y)} ${n((a.x + b.x) / 2)} ${n((a.y + b.y) / 2)}`
  }
  const last = points[points.length - 1]
  return `${d} L ${n(last.x)} ${n(last.y)}`
}
