import { useEffect, useState } from 'react'
import { getFeedbackReport, resolveOrderFeedback } from '@/workos/actions/postCompletion'
import { Btn } from '../ui'

export default function FeedbackReport({ since = 0, orderCode, onResolved }: { since?: number; orderCode?: string; onResolved?: () => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getFeedbackReport>> | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    let alive = true
    setData(null); setError('')
    getFeedbackReport(since).then(result => { if (alive) setData(result) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được CSAT.') })
    return () => { alive = false }
  }, [since, revision])
  return <section className="grid gap-3 border border-line rounded-r2 p-4" aria-label="Đánh giá khách hàng">
    <h2 className="text-sm">Đánh giá khách hàng (CSAT / 5 sao)</h2>
    {error && <p role="alert">{error} <Btn onClick={() => setRevision(v => v + 1)}>Thử lại</Btn></p>}
    {!data && !error && <p role="status">Đang tải đánh giá…</p>}
    {data && <>
      {!orderCode && ([['Theo dịch vụ', data.services], ['Theo chuyên viên duyệt', data.reviewers]] as const).map(([title, groups]) => <div key={title} className="overflow-x-auto"><table className="w-full text-sm text-left"><caption className="text-left">{title}</caption><thead><tr><th>Tên</th><th>Số đánh giá</th><th>Trung bình</th></tr></thead><tbody>{groups.map(g => <tr key={g.key}><td>{g.label}</td><td>{g.count}</td><td>{g.average.toFixed(2)} / 5</td></tr>)}</tbody></table>{!groups.length && <p className="text-sm">Chưa có đánh giá.</p>}</div>)}
      <h3 className="text-sm">Đánh giá thấp cần xử lý</h3>
      {!data.low.filter(o => !orderCode || o.code === orderCode).length && <p className="text-sm">Không có đánh giá cần xử lý.</p>}
      {data.low.filter(o => !orderCode || o.code === orderCode).map(o => <article key={o.code} className="grid gap-2 text-sm border-t border-line py-2">
        <p>{o.code} · {o.feedback.rating} / 5 sao</p><p className="whitespace-pre-wrap break-words">{o.feedback.comment || 'Không có góp ý.'}</p>
        <p>Portfolio: {o.feedback.portfolioConsent ? 'Khách đồng ý' : 'Không cho phép'}</p>
        {data.canResolve && <Btn disabled={!!busy} onClick={async () => {
          setBusy(o.code); setError('')
          try { await resolveOrderFeedback(o.code); setRevision(v => v + 1); onResolved?.() }
          catch (e) { setError(e instanceof Error ? e.message : 'Không xử lý được đánh giá.') }
          finally { setBusy('') }
        }}>{busy === o.code ? 'Đang lưu…' : 'Đánh dấu đã xử lý'}</Btn>}
      </article>)}
    </>}
  </section>
}
