import { useEffect, useState } from 'react'
import { getPipeline } from '@/workos/actions/pipeline'
import { commercialLabels, commercialStages, type PipelineView } from '@/workos/lib/pipeline'
import { canStaff, useStore } from '../store'
import { vnd } from '../ui'

export function PipelineSummary() {
  const { db } = useStore()
  return canStaff(db, 'work.read') ? <Summary /> : null
}
function Summary() {
  const [data, setData] = useState<PipelineView | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    void getPipeline().then(value => { if (alive) setData(value) }).catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [])
  return <section aria-label="Tóm tắt pipeline" className="border border-line rounded-r p-4 grid gap-3">
    <a className="inline-flex items-center min-h-11 text-accent focus-visible:ring-2 focus-visible:ring-accent" href="#/admin/viec/pipeline-ban-hang">Quy trình & Pipeline</a>
    <div aria-live="polite" className="text-sm">{error ? 'Chưa tải được pipeline. Bạn hãy mở pipeline để tải lại.' : !data ? 'Đang tải pipeline…' : <ul className="flex flex-wrap gap-x-5 gap-y-2">{commercialStages.map(stage => {
      const cards = data.cards.filter(card => card.stage === stage)
      return <li key={stage} className="text-xs">{commercialLabels[stage]}: <span className="tabular-nums">{cards.length} · {vnd(cards.reduce((n, card) => n + card.value, 0))}</span></li>
    })}</ul>}</div>
  </section>
}
