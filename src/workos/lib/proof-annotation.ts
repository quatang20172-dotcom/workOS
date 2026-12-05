export type ProofPreset = 'desktop' | 'tablet' | 'mobile'
export const proofWidths: Record<ProofPreset, number> = { desktop: 1280, tablet: 768, mobile: 360 }
export type ProofContext = {
  pageUrl?: string
  preset: ProofPreset
  viewportWidth: number
  scrollY: number
  attachment?: string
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
export function proofFallback(state: 'loading' | 'loaded' | 'error', requested: boolean) { return requested || state === 'error' }
export const matchesThreadFilter = (status: string | undefined, filter: 'all' | 'open' | 'resolved') => filter === 'all' || (filter === 'resolved' ? status === 'resolved' : status !== 'resolved')
export const canChangeClientThread = (before: string, after: string) => (after === 'resolved' && before !== 'resolved') || (before === 'resolved' && after === 'open') || (before === 'confirming' && after === 'open')
export function revisionAnnotations<T extends { text: string; region?: { x: number; y: number; width: number; height: number } }>(items: T[]) {
  return items.filter(a => a.text.trim()).map(a => ({ ...a, text: a.text.trim(), region: a.region ? { width: a.region.width, height: a.region.height } : undefined }))
}
