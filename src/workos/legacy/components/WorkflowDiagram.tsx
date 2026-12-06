import { useId } from 'react'
import type { WorkflowStep } from '@/workos/lib/workflow'

/** Read-only sequence, with full labels in the accessible text list. */
export function WorkflowDiagram({ steps }: { steps: WorkflowStep[] }) {
  const id = useId()
  const diagram = (vertical: boolean) => <svg role="img" aria-label="Sơ đồ thứ tự các bước" viewBox={`0 0 ${vertical ? 280 : steps.length * 220} ${vertical ? steps.length * 110 : 100}`} className={vertical ? 'w-full' : 'min-w-full h-28'} style={vertical ? undefined : { width: steps.length * 220 }}>
    <defs><marker id={`${id}-${vertical}`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="currentColor" /></marker></defs>
    {steps.map((step, i) => {
      const x = vertical ? 20 : i * 220 + 10, y = vertical ? i * 110 + 10 : 10
      return <g key={step.id}><title>{i + 1}. {step.name}, SLA {step.slaHours} giờ</title>
        <rect x={x} y={y} width={vertical ? 240 : 180} height="70" rx="8" fill="white" stroke="currentColor" />
        <text x={x + 12} y={y + 28} fontSize="13" fill="currentColor">{i + 1}. {step.name.length > 21 ? step.name.slice(0, 20) + '…' : step.name}</text>
        <text x={x + 12} y={y + 50} fontSize="12" fill="currentColor">SLA {step.slaHours} giờ</text>
        {i < steps.length - 1 && <line x1={vertical ? 140 : x + 180} y1={vertical ? y + 70 : 45} x2={vertical ? 140 : x + 210} y2={vertical ? y + 100 : 45} stroke="currentColor" markerEnd={`url(#${id}-${vertical})`} />}
      </g>
    })}
  </svg>
  return <figure className="min-w-0 text-ink-2 border border-line rounded-r p-2"><figcaption className="text-sm">Sơ đồ luồng · Chỉ xem</figcaption><p className="hidden md:block text-xs">Bạn cuộn ngang để xem toàn bộ luồng.</p><div role="region" aria-label="Sơ đồ cuộn ngang" tabIndex={0} className="min-w-0 hidden md:block overflow-x-auto focus-visible:ring-2 focus-visible:ring-accent">{diagram(false)}</div><div className="md:hidden">{diagram(true)}</div><ol className="sr-only">{steps.map(s => <li key={s.id}>{s.name} · Thời hạn: {s.slaHours} giờ</li>)}</ol></figure>
}
