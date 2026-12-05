import { useEffect, useState } from 'react'
import { getPostCompletion, saveOrderFeedback } from '@/workos/actions/postCompletion'
import CreateBriefQuote from './CreateBriefQuote'
import { Btn, vnd } from '../ui'

type Data = Awaited<ReturnType<typeof getPostCompletion>>
export default function PostCompletion({ code }: { code: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [repeat, setRepeat] = useState(false)
  const [selected, setSelected] = useState('')
  useEffect(() => {
    let alive = true
    setData(null); setError(''); setSaved(false); setRepeat(false); setSelected('')
    getPostCompletion(code).then(next => {
      if (!alive) return
      setData(next); setRating(next.feedback?.rating ?? 0); setComment(next.feedback?.comment ?? ''); setConsent(next.feedback?.portfolioConsent ?? false)
    }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được thông tin.') })
    return () => { alive = false }
  }, [code, revision])
  if (!data) return <section className="grid gap-2">{error ? <p role="alert">{error} <Btn onClick={() => setRevision(v => v + 1)}>Thử lại</Btn></p> : <p role="status">Đang tải thông tin sau hoàn tất…</p>}</section>
  return <section className="border border-line rounded-r2 p-4 grid gap-4" aria-label="Sau hoàn tất">
    <form className="grid gap-3" onSubmit={async e => {
      e.preventDefault(); if (busy || !rating) return
      setBusy(true); setError(''); setSaved(false)
      try { const feedback = await saveOrderFeedback(code, { rating, comment, portfolioConsent: consent }); setData({ ...data, feedback }); setSaved(true) }
      catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được đánh giá.') }
      finally { setBusy(false) }
    }}>
      <h2 className="text-sm">Đánh giá kết quả</h2>
      <fieldset disabled={busy} className="flex flex-wrap gap-3"><legend className="text-sm mb-2">Bạn hài lòng ở mức nào?</legend>{[1, 2, 3, 4, 5].map(n => <label key={n} className="inline-flex gap-1 items-center min-h-11"><input required type="radio" name={`rating-${code}`} value={n} checked={rating === n} onChange={() => { setRating(n); setSaved(false) }} />{n} ★</label>)}</fieldset>
      <label className="grid gap-1 text-sm">Góp ý<textarea disabled={busy} className="border border-line rounded-r p-2" maxLength={4000} value={comment} onChange={e => { setComment(e.target.value); setSaved(false) }} /></label>
      <label className="flex items-center gap-2 min-h-11 text-sm"><input disabled={busy} type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setSaved(false) }} />Cho phép dùng làm portfolio</label>
      <p className="text-xs text-ink-3">Bạn có thể sửa đánh giá và rút lại sự đồng ý tại đây.</p>
      <Btn type="submit" disabled={busy || !rating}>{busy ? 'Đang lưu…' : 'Lưu đánh giá'}</Btn>
      {saved && <p role="status">Đã lưu đánh giá.</p>}
    </form>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    <Btn onClick={() => { setRepeat(v => !v); setSelected('') }}>Đặt lại việc này</Btn>
    {repeat && <CreateBriefQuote key={code} initialDraft={data.draft} serviceCode={data.draft.serviceCode} onClose={() => setRepeat(false)} />}
    <h2 className="text-sm">Gợi ý tiếp theo</h2>
    <p className="text-sm text-ink-3">Logo → nội dung mạng xã hội; landing page → nội dung bán hàng phục vụ quảng cáo. Giá chưa gồm ngân sách chạy quảng cáo.</p>
    {!data.packages.length && <p className="text-sm">Chưa có gói phù hợp đang bán. Liên hệ Studio để tư vấn.</p>}
    {data.packages.map(p => <div key={p.code} className="flex flex-wrap gap-3 items-center text-sm"><span>{p.name} · {vnd(p.price)}</span><Btn onClick={() => { setSelected(p.code); setRepeat(false) }}>Chọn gói</Btn></div>)}
    {selected && <CreateBriefQuote key={selected} serviceCode={selected} onClose={() => setSelected('')} />}
  </section>
}
