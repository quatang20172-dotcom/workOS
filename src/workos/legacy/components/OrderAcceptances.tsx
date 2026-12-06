import { useEffect, useState } from 'react'
import { listOrderAcceptances } from '@/workos/actions/reviewRounds'
import { routeHash } from '../nav'
import { Btn, day } from '../ui'

type Records = Awaited<ReturnType<typeof listOrderAcceptances>>

export function OrderAcceptances({ code, staff = false }: { code: string; staff?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  return <section className="my-4 grid gap-2 rounded-r border border-line p-3" aria-label="Biên bản nghiệm thu">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-medium">Biên bản nghiệm thu</h2>
      <Btn type="button" aria-expanded={expanded} onClick={() => setExpanded(previous => !previous)}>{expanded ? 'Thu gọn' : 'Xem biên bản'}</Btn>
    </div>
    {expanded ? <AcceptanceList key={code} code={code} staff={staff} /> : null}
  </section>
}

function AcceptanceList({ code, staff }: { code: string; staff: boolean }) {
  const [records, setRecords] = useState<Records | 'error' | null>(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    listOrderAcceptances(code).then(rows => { if (current) setRecords(rows) }, () => { if (current) setRecords('error') })
    return () => { current = false }
  }, [code, attempt])
  if (records === null) return <p role="status" className="text-sm">Đang tải biên bản…</p>
  if (records === 'error') return <div className="flex flex-wrap items-center gap-2">
    <p role="alert" className="text-sm">Không tải được biên bản.</p>
    <Btn type="button" onClick={() => { setRecords(null); retry(previous => previous + 1) }}>Thử lại</Btn>
  </div>
  if (!records.length) return <p className="text-sm text-ink-2">Chưa có biên bản nghiệm thu điện tử.</p>
  return <ul className="grid gap-2 text-sm">{records.map(record => <li key={record.roundId} className="flex flex-wrap items-center justify-between gap-2 border-t border-line">
    <span>Vòng {record.roundNumber} · {day(Date.parse(record.approvedAt))}</span>
    <a className="inline-flex min-h-11 items-center px-2 text-accent underline" href={routeHash(['bien-ban-nghiem-thu', staff ? 'studio' : 'khach', code, record.roundId])}>Mở bản in<span className="sr-only"> vòng {record.roundNumber}</span></a>
  </li>)}</ul>
}
