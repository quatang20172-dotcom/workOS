import { Fragment } from 'react'

/**
 * Horizontal progress stepper for a job: done steps get a check, the current step is emphasised,
 * future steps are muted. On phones it collapses to "Bước 3/7 · Sản xuất" with a thin progress bar.
 */
export function JobStepper({ steps, current, canceled = false, label = 'Tiến độ việc' }: { steps: readonly string[]; current: number; canceled?: boolean; label?: string }) {
  const at = canceled ? -1 : current
  const pct = at < 0 ? 0 : Math.round(((at + 1) / steps.length) * 100)
  return <div className="min-w-0">
    <div className="md:hidden grid gap-1.5" aria-hidden="true">
      <p className="text-ui"><span className="text-ink-3">{canceled ? 'Đã hủy' : `Bước ${at + 1}/${steps.length}`}</span>{!canceled && <> · <b className="font-medium">{steps[at]}</b></>}</p>
      <div className="h-1 rounded-full bg-hover overflow-hidden"><i className="block h-full bg-accent" style={{ width: `${pct}%` }} /></div>
    </div>
    <ol aria-label={label} className="max-md:sr-only flex items-center gap-0 min-w-0">
      {steps.map((step, i) => {
        const done = at > i, now = at === i
        return <Fragment key={step}>
          {i > 0 && <li aria-hidden="true" className={`flex-1 min-w-3 h-px ${at >= i ? 'bg-accent' : 'bg-line'}`} />}
          <li aria-current={now ? 'step' : undefined} className="flex items-center gap-1.5 shrink-0 px-1">
            <span className={`size-6 rounded-full grid place-items-center text-2xs font-medium tabular-nums ${done ? 'bg-accent text-white' : now ? 'bg-white text-accent ring-2 ring-accent' : 'bg-soft text-ink-3'}`}>{done ? '✓' : i + 1}</span>
            <span className={`text-xs whitespace-nowrap ${now ? 'text-ink font-medium' : done ? 'text-ink-2' : 'text-ink-3'}`}>{step}{done && <span className="sr-only"> (xong)</span>}</span>
          </li>
        </Fragment>
      })}
    </ol>
  </div>
}
