import { createReviewLink, revokeReviewLink } from '@/workos/actions/reviewLinks'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { jobHref, revisionNeededReason } from '../lib/job-detail'
import { acceptReviewMinorChanges, decideReviewRound, listReviewRounds, openReviewRound, setReviewDue } from '@/workos/actions/reviewRounds'
import type { ReviewRound, ReviewStatus } from '@/workos/server/collections/review-round-policy'
import { canStaff, useStore, type Order } from '../store'
import { Btn } from '../ui'

const labels: Record<ReviewStatus, string> = { pending: 'Chờ quyết định', approved: 'Đã duyệt', approved_with_changes: 'Duyệt kèm sửa nhỏ', changes_requested: 'Yêu cầu sửa' }
export function ReviewRoundSummary({ o }: { o: Order }) {
  const { db } = useStore()
  const current = o.reviewRounds?.filter(r => r.version === o.version)
  const round = current?.find(r => r.stage === 'client') ?? current?.find(r => r.stage === 'internal_qc')
  if (!round) return <span className="text-xs text-ink-3">Chưa mở vòng duyệt</span>
  const holder = round.stage === 'client' ? 'Khách hàng' : db.staff.find(s => s.id === o.reviewer)?.name ?? 'Studio chưa phân công'
  return <span className="block text-xs">{round.stage === 'client' ? 'Khách duyệt' : 'Kiểm tra nội bộ'} · {labels[round.status]} · {holder}{round.status === 'pending' && round.dueAt && Date.parse(round.dueAt) < Date.now() && <strong className="text-warn"> · Quá hạn phản hồi</strong>}</span>
}

type ListedRound = ReviewRound & { overdue: boolean }
/** Merge a round returned by a review action into the listed rounds; null when the result is not a round. */
export function applyRound(rounds: ListedRound[], result: unknown): ListedRound[] | null {
  if (!result || typeof result !== 'object') return null
  const r = result as Partial<ReviewRound>
  if (typeof r.id !== 'string' || typeof r.version !== 'number' || (r.stage !== 'internal_qc' && r.stage !== 'client') || typeof r.status !== 'string') return null
  const next: ListedRound = { ...(r as ReviewRound), overdue: false }
  const at = rounds.findIndex(x => x.id === next.id)
  return at === -1 ? [...rounds, next] : rounds.map((x, i) => i === at ? { ...x, ...next, overdue: x.overdue && next.status === 'pending' } : x)
}

export function ReviewRoundPanel({ o, staff = false, readOnly = false }: { o: Order; staff?: boolean; readOnly?: boolean }) {
  const { db, syncApp } = useStore()
  const [rounds, setRounds] = useState<(ReviewRound & { overdue: boolean })[]>([])
  const [shareLink, setShareLink] = useState('')
  const [shareExpiry, setShareExpiry] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [due, setDue] = useState('')
  const [revision, setRevision] = useState(0)
  const canManage = staff && (canStaff(db, 'work.manage') || canStaff(db, 'approvals.manage'))
  const canQC = staff && canStaff(db, 'approvals.manage')
  const [pending, setPending] = useState('')
  const [loadedFor, setLoadedFor] = useState('')
  useEffect(() => {
    let alive = true
    // Refetch quietly when the same order changes state, so the panel never blanks after an action.
    const key = `${o.code}:${o.version}`
    if (loadedFor !== key) { setLoading(true); setRounds([]) }
    setError('')
    void listReviewRounds(o.code).then(r => { if (alive) { setRounds(r); setLoadedFor(key) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được vòng duyệt.') }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [o.code, o.version, o.job, revision])
  useEffect(() => { setShareLink(''); setShareExpiry('') }, [o.code, o.version])
  const current = rounds.filter(r => r.version === o.version)
  const qc = current.find(r => r.stage === 'internal_qc')
  const client = current.find(r => r.stage === 'client')
  const round = client ?? qc
  async function perform(action: () => Promise<unknown>, what = 'Đang lưu…') {
    if (busy) return
    setBusy(true); setPending(what); setError('')
    try {
      const result = await action()
      setNote('')
      // Actions that return the round update the panel at once; the order snapshot refreshes in the background.
      const updated = applyRound(rounds, result)
      if (updated) setRounds(updated); else setRevision(n => n + 1)
      void syncApp().catch(() => undefined)
    }
    catch (e) { const message = e instanceof Error ? e.message : 'Không lưu được vòng duyệt.'; setError(message); toast.error(message) }
    finally { setBusy(false); setPending('') }
  }
  const decide = (decision: Exclude<ReviewStatus, 'pending'>) => round && perform(() => decideReviewRound({ code: o.code, roundId: round.id, decision, note }), decision === 'changes_requested' ? 'Đang gửi yêu cầu sửa…' : 'Đang duyệt…')
  const active = !readOnly && !['completed', 'canceled', 'awaiting_deposit'].includes(o.status)
  return <section id="job-review" className="scroll-mt-48 border border-line rounded-r2 p-4 grid gap-3" aria-label="Vòng duyệt">
    <h3 className="text-sm">Vòng duyệt · {o.version > 0 ? `Bản ${o.version}` : 'Chưa có bản nháp'}</h3>
    {loading ? <p role="status">Đang tải vòng duyệt…</p> : <>
      {!round && <p className="text-xs text-ink-3">{staff ? 'Chưa mở vòng duyệt cho phiên bản này.' : 'Chờ Studio hoàn tất kiểm tra chất lượng và mở vòng khách.'}</p>}
      {round && <><p className="text-sm">{round.stage === 'internal_qc' ? 'Kiểm tra nội bộ · Studio' : 'Duyệt khách hàng · Khách hàng'} · {labels[round.status]}</p>
        <p className={`text-xs ${round.overdue ? 'text-warn' : 'text-ink-3'}`}>{round.overdue && 'Quá hạn phản hồi · '}{round.dueAt ? `Hạn phản hồi: ${new Date(round.dueAt).toLocaleString('vi-VN')}` : 'Chưa đặt hạn phản hồi'}</p>
        {round.note && <p className="text-sm whitespace-pre-wrap">{round.note}</p>}
        {round.minorChangesStatus && <p className="text-xs">{round.minorChangesStatus === 'accepted' ? 'Studio đã chấp thuận sửa nhỏ miễn phí.' : 'Sửa nhỏ chờ Studio chấp thuận miễn phí; đơn tiếp tục bàn giao.'}</p>}
      </>}
      {canManage && active && client?.status === 'pending' && <div className="grid gap-2">
        <div className="flex flex-wrap gap-2"><button className="min-h-11 border border-line rounded-r px-3" disabled={busy} onClick={() => void perform(async () => {
          const result = await createReviewLink({ code: o.code, roundId: client.id })
          // Keep the bearer link only in this mounted panel, never in browser storage.
          const url = `${window.location.origin}${window.location.pathname}#/duyet/${result.token}`
          setShareLink(url); setShareExpiry(result.expiresAt)
        })}>Tạo link duyệt</button><button className="min-h-11 border border-line rounded-r px-3" disabled={busy} onClick={() => void perform(async () => { await revokeReviewLink({ code: o.code, roundId: client.id }); setShareLink(''); setShareExpiry('') })}>Thu hồi link duyệt</button></div>
        <p className="text-xs">Ai có link đều xem và duyệt được. Link hết hạn sau 7 ngày. Tạo mới sẽ thay thế link cũ.</p>
        {shareLink && <><label className="grid gap-1 text-sm">Link duyệt<input className="min-h-11 border border-line rounded-r p-2 w-full" readOnly value={shareLink} onFocus={e => e.currentTarget.select()} /></label><p className="text-xs">Hết hạn: {new Date(shareExpiry).toLocaleString('vi-VN')}</p></>}
      </div>}
      {staff && active && o.job === 'revision_requested' && <p className="text-xs text-warn-ink">{revisionNeededReason(o.version)}{canStaff(db, 'work.manage') && <> <a className="text-accent underline" href={jobHref(o.code, 'tep')}>Nộp bản sửa</a></>}</p>}
      {canManage && active && o.version > 0 && !qc && o.job !== 'revision_requested' && <Btn disabled={busy} onClick={() => void perform(() => openReviewRound({ code: o.code, version: o.version, stage: 'internal_qc' }), 'Đang mở vòng kiểm tra…')}>Mở vòng Kiểm tra nội bộ</Btn>}
      {canManage && active && qc?.status === 'approved' && !client && <Btn disabled={busy} onClick={() => void perform(() => openReviewRound({ code: o.code, version: o.version, stage: 'client' }), 'Đang mở vòng khách duyệt…')}>Mở vòng khách duyệt</Btn>}
      {round?.status === 'pending' && active && ((canQC && round.stage === 'internal_qc') || (!staff && round.stage === 'client')) && <>
        <label className="grid gap-1 text-sm">Ghi chú quyết định<textarea maxLength={3000} value={note} onChange={e => setNote(e.target.value)} className="border border-line rounded-r p-2" rows={3} /></label>
        <div className="flex gap-2 flex-wrap"><Btn kind="primary" disabled={busy} onClick={() => void decide('approved')}>Duyệt</Btn>
          {!staff && <Btn disabled={busy || !note.trim()} onClick={() => void decide('approved_with_changes')}>Duyệt kèm sửa nhỏ</Btn>}
          <Btn disabled={busy || (!staff && o.revisionsUsed >= o.includedRevisions + o.extraRevisions)} onClick={() => void decide('changes_requested')}>Yêu cầu sửa{!staff && ' (1 lượt)'}</Btn></div>
        {!staff && <p className="text-xs text-ink-3">Duyệt kèm sửa nhỏ bắt buộc có ghi chú. Miễn phí khi Studio đồng ý.</p>}
      </>}
      {!readOnly && canManage && round?.minorChangesStatus === 'pending_studio' && o.status !== 'canceled' && <Btn disabled={busy} onClick={() => void perform(() => acceptReviewMinorChanges({ code: o.code, roundId: round.id }))}>Chấp thuận sửa nhỏ miễn phí</Btn>}
      {canManage && round?.status === 'pending' && active && <div className="flex gap-2 flex-wrap items-end"><label className="grid gap-1 text-xs">Hạn phản hồi mới<input type="datetime-local" value={due} onChange={e => setDue(e.target.value)} className="border border-line rounded-r p-2" /></label><Btn disabled={busy || !due} onClick={() => void perform(() => setReviewDue({ code: o.code, roundId: round.id, dueAt: new Date(due).toISOString() }))}>Đặt hạn</Btn><Btn disabled={busy || !round.dueAt} onClick={() => void perform(() => setReviewDue({ code: o.code, roundId: round.id, dueAt: null }))}>Bỏ hạn</Btn></div>}
      {rounds.length > 0 && <details><summary className="text-xs cursor-pointer">Lịch sử vòng duyệt ({rounds.length})</summary><ul className="text-xs grid gap-1 mt-2">{rounds.map(r => <li key={r.id}>Bản {r.version} · {r.stage === 'client' ? 'Khách hàng' : 'Kiểm tra nội bộ'} · {labels[r.status]}{r.decidedAt && ` · ${new Date(r.decidedAt).toLocaleString('vi-VN')}`}</li>)}</ul></details>}
    </>}
    {busy && <p role="status" className="text-xs">{pending || 'Đang lưu…'}</p>}{error && <p role="alert" className="text-xs text-warn">{error}</p>}
  </section>
}
