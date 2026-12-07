import type { ReactNode } from 'react'
import type { StatusTone } from '../lib/status'

const tones: Record<StatusTone, { dot: string; badge: string }> = {
  neutral: { dot: 'bg-idle', badge: 'bg-soft text-ink-2' },
  info: { dot: 'bg-info', badge: 'bg-info-soft text-info-ink' },
  accent: { dot: 'bg-accent', badge: 'bg-accent-soft text-accent-ink' },
  ok: { dot: 'bg-ok', badge: 'bg-ok-soft text-ok-ink' },
  warn: { dot: 'bg-warn', badge: 'bg-warn-soft text-warn-ink' },
  danger: { dot: 'bg-danger', badge: 'bg-danger-soft text-danger-ink' },
}

/** Status pill (dot + soft background). Pick the tone from lib/status.ts so a state looks the same everywhere. */
export function StatusBadge({ tone = 'neutral', label, children, className = '' }: { tone?: StatusTone; label?: ReactNode; children?: ReactNode; className?: string }) {
  return <span data-tone={tone} className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone].badge} ${className}`}>
    <span aria-hidden="true" className={`size-1.5 rounded-full flex-none ${tones[tone].dot}`} />{label ?? children}
  </span>
}

export const toneDotClass = (tone: StatusTone) => tones[tone].dot
