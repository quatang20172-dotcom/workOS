import { useEffect, useState } from 'react'
import { getPipeline } from '@/workos/actions/pipeline'
import { commercialLabels, commercialStages, type PipelineView } from '@/workos/lib/pipeline'
import { canStaff, useStore } from '../store'
import { ErrorState, useLoadTimeout, vnd } from '../ui'

export function PipelineSummary() {
  const { db } = useStore()
  return canStaff(db, 'work.read') ? <Summary /> : null
}
function Summary() {
  const [data, setData] = useState<PipelineView | null>(null)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let alive = true
    setError(false)
    void getPipeline().then(value => { if (alive) setData(value) }).catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [revision])
  const timedOut = useLoadTimeout(!data && !error, undefined, revision)
  const total = data?.cards.length ?? 0
  // Only stages that hold something; empty stages are noise on the dashboard (the full board is one click away).
  const stages = data ? commercialStages.filter(stage => data.cards.some(card => card.stage === stage)) : []
  return <section aria-label="Tóm tắt pipeline" className="border border-line rounded-r2 bg-white min-w-0">
    <header className="flex items-center gap-2 px-4 max-sm:px-3 py-1">
      <h2 className="text-sm flex-1">Pipeline bán hàng{data ? <span className="text-ink-3 tabular-nums font-normal"> · {total}</span> : null}</h2>
      <a className="inline-flex items-center min-h-11 text-ui text-accent" href="#/admin/ban-hang/pipeline-ban-hang">Mở pipeline</a>
    </header>
    <div aria-live="polite" className="text-sm">{error || timedOut ? <div className="p-4 pt-1"><ErrorState message="Chưa tải được pipeline." onRetry={() => setRevision(v => v + 1)} /></div> : !data ? <p role="status" className="p-4 text-ink-3">Đang tải pipeline…</p> : !stages.length ? <p className="px-4 pb-4 text-ink-3">Chưa có cơ hội bán hàng đang mở.</p> : <ul className="grid grid-cols-2 gap-x-6 max-sm:gap-x-4 px-4 max-sm:px-3 pb-1">{stages.map(stage => {
      const cards = data.cards.filter(card => card.stage === stage)
      const value = cards.reduce((n, card) => n + card.value, 0)
      return <li key={stage} className={`flex items-center gap-3 max-sm:gap-2 py-2.5 border-t border-line min-w-0 ${cards.length ? '' : 'text-ink-3'}`}>
        <span className="flex-1 min-w-0 truncate text-ui">{commercialLabels[stage]}</span>
        <span className="text-xs text-ink-3 tabular-nums whitespace-nowrap max-sm:hidden">{vnd(value)}</span>
        <span className={`min-w-7 text-center rounded-full px-2 py-0.5 text-xs tabular-nums ${cards.length ? 'bg-accent-soft text-accent font-medium' : 'bg-soft'}`}>{cards.length}</span>
      </li>
    })}</ul>}</div>
  </section>
}
