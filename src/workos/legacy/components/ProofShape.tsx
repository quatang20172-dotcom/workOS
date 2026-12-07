import type { ProofShape as Shape } from '@/workos/lib/proof-annotation'

const r = (v: number) => Number(v.toFixed(2))
// Quadratic midpoints smooth sampled pointer input (same curve as proofPath, in rendered px).
function smooth(points: { x: number; y: number }[]) {
  let d = `M ${r(points[0].x)} ${r(points[0].y)}`
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1]
    d += ` Q ${r(a.x)} ${r(a.y)} ${r((a.x + b.x) / 2)} ${r((a.y + b.y) / 2)}`
  }
  const last = points[points.length - 1]
  return `${d} L ${r(last.x)} ${r(last.y)}`
}

/** Renders a stored vector mark. Points are % of the media; w/h are the rendered size in px so strokes,
 *  arrow heads and text keep their proportions on tall full-page screenshots and video frames. */
export function ProofShape({ shape, w = 100, h = 100 }: { shape: Shape; w?: number; h?: number }) {
  const sx = w / 100, sy = h / 100
  const pts = shape.points.map(p => ({ x: p.x * sx, y: p.y * sy }))
  const a = pts[0], b = pts[pts.length - 1]
  if (!a || !b) return null
  const px = w >= 200 // real pixel space; tests and unmeasured surfaces fall back to the 100-unit box
  const width = px ? shape.stroke * 1.5 + 0.5 : shape.stroke / 3
  if (shape.tool === 'text') return <text x={a.x} y={a.y} fill={shape.color} fontSize={px ? 12 + shape.stroke * 2 : Math.max(2, shape.stroke)} fontWeight={600} paintOrder="stroke" stroke="#fff" strokeWidth={px ? 3 : 0.4}>{shape.label}</text>
  if (shape.tool === 'rect') return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} fill="none" stroke={shape.color} strokeWidth={width} rx={px ? 4 : 0.5} />
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  const len = px ? 10 + shape.stroke * 2 : 3
  const head = [0.5, -0.5].map(offset => ({ x: b.x - len * Math.cos(angle + offset), y: b.y - len * Math.sin(angle + offset) }))
  return <g fill="none" stroke={shape.color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={shape.tool === 'highlight' ? 0.35 : 1}>
    <path d={shape.tool === 'arrow' ? `M ${a.x} ${a.y} L ${b.x} ${b.y}` : smooth(pts)} strokeWidth={shape.tool === 'highlight' ? width * 4 : undefined} />
    {shape.tool === 'arrow' && <path d={`M ${head[0].x} ${head[0].y} L ${b.x} ${b.y} L ${head[1].x} ${head[1].y}`} />}
  </g>
}
