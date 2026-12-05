import { useEffect, useState } from 'react'
import { collectAgentSignals, getAgentImprovement, proposeAgentImprovement, runAgentImprovementEval, updateAgentImprovement } from '@/workos/actions/agentImprovement'
import type { ImprovementState } from '@/workos/lib/agent-improvement'
import { Btn } from '../ui'
import { moduleArea, moduleField } from './ModuleWorkspace'

export function AgentImprovementPanel({ agent, tab, manage }: { agent: string; tab: number; manage: boolean }) {
  const [admin, setAdmin] = useState(false)
  const [state, setState] = useState<ImprovementState | null>(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [input, setInput] = useState(''), [rubric, setRubric] = useState(''), [cap, setCap] = useState(2), [threshold, setThreshold] = useState(80)
  useEffect(() => { let live = true; setState(null); setError(''); void getAgentImprovement(agent).then(s => { if (live) { setState(s); setAdmin(s.canAdmin); setThreshold(s.threshold) } }).catch(e => { if (live) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.') }); return () => { live = false } }, [agent])
  async function perform(work: () => Promise<ImprovementState>) { if (busy) return; setBusy(true); setError(''); try { setState(await work()) } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được.'); try { setState(await getAgentImprovement(agent)) } catch { /* Keep the action error visible. */ } } finally { setBusy(false) } }
  const command = (command: 'approve' | 'reject' | 'publish' | 'rollback' | 'case' | 'threshold', target?: string) => updateAgentImprovement({ agent, revision: state!.revision, command, target, input, rubric, threshold })
  return <section className="grid gap-4 mt-4" aria-busy={busy}>
    {error && <p role="alert" className="text-warn">{error}</p>}
    {!state ? <p>{error ? 'Hãy mở lại tab hoặc tải lại trang.' : 'Đang tải cải tiến…'}</p> : <>
      <p className="text-sm">Đang dùng {state.current} · Ngưỡng {state.threshold}%. Đề xuất luôn chờ duyệt; duyệt chỉ tạo bản ứng viên.</p>
      {tab === 0 && <>
        {manage && <Btn disabled={busy} onClick={() => void perform(() => collectAgentSignals(agent))}>Làm mới tín hiệu</Btn>}
        {!state.signals.length && <p>Chưa có phản hồi. Thu thập từ các lượt chạy hoàn tất.</p>}
        {state.signals.map(s => <article key={s.id} className="border-b border-line pb-3 text-sm break-words"><p>{{ revision: 'Khách yêu cầu sửa', rejection: 'Studio từ chối', qa: 'Điểm QA', rating: 'Khách đánh giá', usage: 'Chi phí / thời gian' }[s.kind]} · {s.version || 'Chưa ghi phiên bản'} · Run {s.run}</p><p className="whitespace-pre-wrap">{s.reason}</p><p>{s.score !== undefined ? `${s.score}% · ` : ''}{s.costUsd !== undefined ? `${s.costUsd} USD · ` : ''}{s.durationMs !== undefined ? `${Math.round(s.durationMs / 1000)} giây` : ''}</p>{admin && s.kind !== 'usage' && <Btn disabled={busy} onClick={() => void perform(() => updateAgentImprovement({ agent, revision: state.revision, command: 'case', target: s.id }))}>Tạo test từ lỗi thật</Btn>}</article>)}
      </>}
      {tab === 1 && <>
        <p className="text-sm">AgentRun thực thi thật, trần 1 USD/lượt đề xuất. Không tự thêm kiến thức đã duyệt.</p>
        {manage && <Btn disabled={busy} onClick={() => void perform(() => proposeAgentImprovement(agent))}>Đề xuất cải tiến</Btn>}
        {!state.proposals.length && <p>Chưa có đề xuất.</p>}
        {state.proposals.map(p => <article key={p.id} className="grid gap-2 border-b border-line pb-3"><p>{p.status === 'proposed' ? 'Chờ duyệt' : p.status === 'approved' ? 'Đã tạo ứng viên' : 'Đã từ chối'}</p><p className="whitespace-pre-wrap">{p.lesson}</p><details><summary>So sánh hướng dẫn</summary><div className="grid md:grid-cols-2 gap-3"><div><h4>Hiện tại</h4><pre className="whitespace-pre-wrap break-words">{state.versions.find(v => v.id === state.current)?.instructions}</pre></div><div><h4>Đề xuất</h4><pre className="whitespace-pre-wrap break-words">{p.instructions}</pre></div></div></details>{manage && p.status === 'proposed' && <div className="flex gap-2"><Btn disabled={busy} onClick={() => void perform(() => command('approve', p.id))}>Duyệt tạo ứng viên</Btn><Btn disabled={busy} onClick={() => void perform(() => command('reject', p.id))}>Từ chối</Btn></div>}</article>)}
      </>}
      {tab === 2 && <>
        {admin && <fieldset disabled={busy} className="grid gap-3"><label>Đầu vào<textarea className={moduleArea} value={input} onChange={e => setInput(e.target.value)} /></label><label>Tiêu chí / rubric<textarea className={moduleArea} value={rubric} onChange={e => setRubric(e.target.value)} /></label><Btn disabled={!input.trim() || !rubric.trim()} onClick={() => void perform(() => command('case'))}>Thêm bài kiểm tra</Btn><label>Trần tổng USD (ít nhất 2 USD/test, tối đa 20)<input type="number" className={moduleField} min={2} max={20} value={cap} onChange={e => setCap(Number(e.target.value))} /></label><p className="text-sm">Mỗi test chạy sinh câu trả lời và chấm điểm riêng. Chạy thật có phí. Điểm do AI đánh giá cần người kiểm tra.</p><div className="flex flex-wrap gap-2">{state.versions.map(v => <Btn key={v.id} disabled={!state.cases.length} onClick={() => void perform(() => runAgentImprovementEval(agent, v.id, cap))}>Chạy kiểm tra {v.id}</Btn>)}</div></fieldset>}
        {!state.cases.length && <p>Chưa có bài kiểm tra.</p>}{state.cases.map(c => <details key={c.id}><summary>{c.input.slice(0, 100)}</summary><p className="whitespace-pre-wrap">{c.input}</p><p className="whitespace-pre-wrap">Tiêu chí: {c.rubric}</p></details>)}
        {state.evals.map(e => <article key={e.id}><p>{e.version} · {e.score.toFixed(1)}% · {new Date(e.createdAt).toLocaleString('vi-VN')}</p>{e.scores.map(s => <p key={s.caseId} className="text-sm">{s.caseId}: {s.score}% — {s.reason}</p>)}</article>)}
      </>}
      {tab === 3 && <>
        {admin && <div className="flex flex-wrap gap-2"><label>Ngưỡng %<input type="number" min={0} max={100} className={moduleField} value={threshold} onChange={e => setThreshold(Number(e.target.value))} /></label><Btn disabled={busy} onClick={() => void perform(() => command('threshold'))}>Lưu ngưỡng</Btn></div>}
        <p className="text-sm">Phát hành cần eval bản hiện tại và ứng viên trên cùng bộ test, đạt ngưỡng và không giảm điểm. Quay lại chỉ dùng bản đã phát hành.</p>
        {state.versions.map(v => {
          const signals = state.signals.filter(s => s.version === v.id), runs = new Set(signals.filter(s => s.kind === 'usage').map(s => s.run)).size
          const revised = new Set(signals.filter(s => s.kind === 'revision').map(s => s.run)).size
          const score = state.evals.filter(e => e.version === v.id).at(-1)?.score
          return <article key={v.id} className="grid gap-2 border-b border-line pb-3"><p>{v.id} {v.id === state.current ? '· Đang dùng' : ''} · {score === undefined ? 'Chưa có điểm' : `${score.toFixed(1)}%`} · Tỷ lệ lượt cần sửa: {runs ? `${Math.round(revised / runs * 100)}% (${runs} lượt)` : 'Chưa có dữ liệu'}</p><details><summary>Hướng dẫn và bài học</summary><pre className="whitespace-pre-wrap break-words">{[v.instructions, ...v.lessons].join('\n\n')}</pre></details>{admin && v.id !== state.current && <div className="flex flex-wrap gap-2"><Btn disabled={busy} onClick={() => void perform(() => command('publish', v.id))}>Phát hành</Btn>{(v.id === 'v1' || state.history.some(h => h.version === v.id)) && <Btn disabled={busy} onClick={() => void perform(() => command('rollback', v.id))}>Quay lại phiên bản</Btn>}</div>}</article>
        })}
        {state.history.map((h, i) => <p key={i} className="text-sm">{h.action === 'publish' ? 'Phát hành' : 'Quay lại'} {h.version} · {new Date(h.at).toLocaleString('vi-VN')}</p>)}
      </>}
    </>}
  </section>
}
