import { useCallback, useEffect, useState } from 'react'
import { consolidateAgentMemories, draftAgentLesson, listAgentMemories, proposeAgentMemory, reviewAgentMemory } from '@/workos/actions/agentMemory'
import type { AgentMemory } from '@/workos/lib/agent-memory'
import type { ModuleSnapshot } from '@/workos/lib/modules'
import { Btn, Empty, Modal } from '../ui'
import { moduleArea, moduleField } from './ModuleWorkspace'

const labels = { proposed: 'Chờ duyệt', approved: 'Đang áp dụng', rejected: 'Không áp dụng', retired: 'Đã ngừng' }
export function AgentMemoryPanel({ data }: { data: ModuleSnapshot }) {
  const [memories, setMemories] = useState<AgentMemory[]>([])
  const [status, setStatus] = useState<AgentMemory['status']>('proposed')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [agent, setAgent] = useState('')
  const [run, setRun] = useState('')
  const [orderCode, setOrderCode] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [correction, setCorrection] = useState('')
  const [note, setNote] = useState('')
  const load = useCallback(async () => setMemories((await listAgentMemories()).filter(m => data.agents.some(a => a.id === m.agent))), [data.agents])
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : 'Không tải được bộ nhớ.')) }, [load])
  async function perform(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError('')
    try { await action(); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được bài học.') } finally { setBusy(false) }
  }
  const canPropose = data.permissions.includes('work.manage')
  const canReview = data.permissions.includes('agents.manage')
  const selectedRun = data.runs.find(r => r.id === run)
  return <section className="grid gap-3 border-t border-line pt-5">
    <div className="flex items-center gap-3 flex-wrap"><h2 className="text-sm">Bộ nhớ & đào tạo</h2>{canReview && data.agents.length > 0 && <Btn className="ml-auto" disabled={busy} onClick={() => void perform(async () => { let checked = 0, created = 0; for (const a of data.agents) { const r = await consolidateAgentMemories(a.id); checked += r.checked; created += r.created } setNote(created ? `Đã đánh giá ${checked} bài học, có ${created} đề xuất gộp chờ duyệt.` : `Đã đánh giá ${checked} bài học, chưa thấy bài cần gộp.`); if (created) setStatus('proposed') })}>{busy ? 'Đang đánh giá…' : 'AI đánh giá & gộp bài học'}</Btn>}{canPropose && <Btn className={canReview ? '' : 'ml-auto'} disabled={!data.agents.length || busy} onClick={() => { setAgent(data.agents[0]?.id ?? ''); setRun(''); setOrderCode(''); setTitle(''); setBody(''); setCorrection(''); setOpen(true) }}>Thêm bài học</Btn>}</div>
    <div className="flex flex-wrap gap-2" aria-label="Trạng thái bài học">{(Object.keys(labels) as AgentMemory['status'][]).map(s => <Btn key={s} kind={status === s ? 'primary' : 'ghost'} size="s" onClick={() => setStatus(s)}>{labels[s]} ({memories.filter(m => m.status === s).length})</Btn>)}</div>
    {note && <p role="status" className="text-[13px] text-ink-2">{note}</p>}
    {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
    <ul className="divide-y divide-line">{memories.filter(m => m.status === status).map(m => <li key={m.id} className="py-4 grid gap-2"><div className="flex flex-wrap gap-2 items-center"><b className="text-sm">{m.title}</b><span className="text-xs text-ink-3">{data.agents.find(a => a.id === m.agent)?.name ?? 'Agent'} · {m.customer ? 'Riêng khách hàng' : 'Nghiệp vụ chung'}</span></div><p className="text-[13px] whitespace-pre-wrap break-words text-ink-2">{m.body}</p><p className="text-xs text-ink-3">{new Date(m.createdAt).toLocaleString('vi-VN')}{m.sourceRun && ' · Từ lượt chạy'}{m.order && ' · Có đơn hàng'}{m.sourceComments?.length ? ` · ${m.sourceComments.length} góp ý nguồn` : ''}{m.mergeOf?.length ? ` · Gộp từ ${m.mergeOf.length} bài: ${m.mergeOf.map(id => memories.find(x => x.id === id)?.title ?? 'bài cũ').join('; ')}` : ''}</p>{m.reviewNote && <p className="text-xs text-ink-3">{m.reviewNote}</p>}{canReview && <div className="flex gap-2">{m.status === 'proposed' && <><Btn disabled={busy} size="s" kind="primary" onClick={() => void perform(() => reviewAgentMemory({ id: m.id, status: 'approved' }))}>Duyệt bài học</Btn><Btn disabled={busy} size="s" onClick={() => void perform(() => reviewAgentMemory({ id: m.id, status: 'rejected' }))}>Không áp dụng</Btn></>}{m.status === 'approved' && <Btn disabled={busy} size="s" onClick={() => void perform(() => reviewAgentMemory({ id: m.id, status: 'retired' }))}>Ngừng áp dụng</Btn>}</div>}</li>)}</ul>
    {!memories.some(m => m.status === status) && <Empty text="Chưa có bài học ở trạng thái này." hint="Bài học xuất hiện sau khi có đề xuất hoặc đổi bộ lọc trạng thái." />}
    {open && <Modal wide title="Bài học cho agent" onClose={() => { if (!busy) setOpen(false) }}>
      <label className="grid gap-2 text-[13px]">Agent<select className={moduleField} value={agent} onChange={e => { setAgent(e.target.value); setRun('') }}>{data.agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <label className="grid gap-2 text-[13px]">Lượt chạy nguồn<select className={moduleField} value={run} onChange={e => setRun(e.target.value)}><option value="">Đào tạo trực tiếp / góp ý đơn hàng</option>{data.runs.filter(r => r.agent === agent && r.status === 'completed').map(r => <option key={r.id} value={r.id}>{r.input.slice(0, 60)} · {new Date(r.createdAt).toLocaleDateString('vi-VN')}</option>)}</select></label>
      {selectedRun && <details className="text-[13px]"><summary className="cursor-pointer text-accent">Kết quả trước khi sửa</summary><p className="whitespace-pre-wrap break-words mt-2">{selectedRun.output}</p></details>}
      <label className="grid gap-2 text-[13px]">Mã đơn hàng (nếu bài học dành riêng khách hàng)<input className={moduleField} maxLength={80} value={orderCode} onChange={e => setOrderCode(e.target.value)} /></label>
      {run && <><label className="grid gap-2 text-[13px]">Góp ý / bản sửa của bạn hoặc chuyên viên<textarea rows={4} maxLength={3000} className={moduleArea} value={correction} onChange={e => setCorrection(e.target.value)} /></label><Btn disabled={busy || correction.trim().length < 5} onClick={() => void perform(async () => { const result = await draftAgentLesson({ run, correction }); setBody(result.body) })}>AI rút bài học</Btn></>}
      <label className="grid gap-2 text-[13px]">Tên bài học<input className={moduleField} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="grid gap-2 text-[13px]">Bài học cần duyệt<textarea rows={5} maxLength={3000} className={moduleArea} value={body} onChange={e => setBody(e.target.value)} /></label>
      {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
      <Btn kind="primary" disabled={busy || title.trim().length < 2 || body.trim().length < 5} onClick={() => void perform(async () => { await proposeAgentMemory({ agent, run: run || undefined, orderCode: orderCode || undefined, title, body }); setOpen(false); setStatus('proposed') })}>{busy ? 'Đang xử lý…' : 'Gửi duyệt'}</Btn>
    </Modal>}
  </section>
}