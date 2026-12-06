import { proofPath, type ProofShape as Shape } from '@/workos/lib/proof-annotation'

export function ProofShape({ shape }: { shape: Shape }) {
  const a = shape.points[0], b = shape.points[shape.points.length - 1]
  if (!a || !b) return null
  if (shape.tool === 'text') return <text x={a.x} y={a.y} fill={shape.color} fontSize={Math.max(2, shape.stroke)}>{shape.label}</text>
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  const head = [0.5, -0.5].map(offset => ({ x: b.x - 3 * Math.cos(angle + offset), y: b.y - 3 * Math.sin(angle + offset) }))
  return <g fill="none" stroke={shape.color} strokeWidth={shape.stroke / 3} strokeLinecap="round" strokeLinejoin="round" opacity={shape.tool === 'highlight' ? 0.35 : 1}>
    <path d={shape.tool === 'arrow' ? `M ${a.x} ${a.y} L ${b.x} ${b.y}` : proofPath(shape.points)} strokeWidth={shape.tool === 'highlight' ? shape.stroke * 2 : undefined} />
    {shape.tool === 'arrow' && <path d={`M ${head[0].x} ${head[0].y} L ${b.x} ${b.y} L ${head[1].x} ${head[1].y}`} />}
  </g>
}
