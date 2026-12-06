import { AgentImprovementPanel } from './AgentImprovementPanel'
import { KnowledgeLibrary } from './KnowledgeLibrary'
import { useState } from 'react'
import { runAgent, saveAgentConfig, setDefaultAgent, type AgentConfig } from '@/workos/actions/modules'
import type { ModuleSnapshot } from '@/workos/lib/modules'
import { agentInput } from '@/workos/lib/runtime-config'
import { Btn, DetailLayout, StatRow } from '../ui'
import { AgentToolsPanel } from './AgentToolsPanel'
import { AgentMemoryPanel } from './AgentMemoryPanel'
import { AgentCostReport } from './AgentCostReport'
import { moduleArea, moduleField } from './ModuleWorkspace'
import { useUnsavedSettings } from './useUnsavedSettings'
import { agentSummary } from '@/workos/lib/agent-settings'
const tabs = ['Cấu hình', 'Chạy thử', 'Lịch sử chạy', 'Bộ nhớ', 'Chi phí', 'Phản hồi', 'Đề xuất', 'Bài kiểm tra', 'Phiên bản', 'Kiến thức']
export function AgentSettingsDetail({ agent, data, reload }: { agent: AgentConfig; data: ModuleSnapshot; reload: () => Promise<unknown> }) {
  const [tab, setTab] = useState(0)
  const [draft, setDraft] = useState(agent)
  const [baseline, setBaseline] = useState(agent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [prompt, setPrompt] = useState('Đề xuất 3 ý tưởng từ brief, nêu rõ giả định và điều cần hỏi lại.')
  const [output, setOutput] = useState('')
  const [service, setService] = useState('*')
  const [stage, setStage] = useState<'production' | 'quality'>('production')
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  useUnsavedSettings(dirty)
  const canManage = data.permissions.includes('agents.manage')
  const ownRuns = data.runs.filter(r => r.agent === agent.id)
  const scoped = { ...data, agents: [agent], runs: ownRuns }
  const summary = data.agentSummaries?.[agent.id] ?? agentSummary(data.runs, agent.id)
  const parsed = agentInput.safeParse(draft)
  const set = <K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => setDraft(old => ({ ...old, [key]: value }))
  async function perform(action: () => Promise<unknown>) { if (busy) return; setBusy(true); setError(''); try { await action(); await reload() } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được.') } finally { setBusy(false) } }
  return <DetailLayout title={agent.name} back={() => { window.location.hash = '#/admin/agent' }} tabs={<div role="tablist" aria-label="Chi tiết trợ lý" className="flex flex-wrap gap-2">{tabs.map((label, i) => <Btn key={label} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>{label}</Btn>)}</div>}>
    <StatRow items={[{ label: 'Trạng thái', value: agent.enabled ? 'Bật' : 'Tắt' }, { label: '30 ngày', value: `${summary.runs} lượt` }, { label: 'Chi phí USD ghi nhận', value: `$${summary.usd}` }, { label: 'Chi phí credit', value: summary.credits, hint: `${summary.unknown} lượt chưa có chi phí; credit có thể là ước tính` }]} />
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {tab === 0 && <div className="grid gap-4 mt-4"><fieldset disabled={!canManage || busy} className="grid gap-4">
      {(['name', 'role', 'description', 'model', 'remoteAgentId'] as const).map((key, index) => <label key={key} className="grid gap-2 text-sm">{['Tên trợ lý', 'Vai trò', 'Mô tả', 'Model (trống = mặc định máy chủ)', 'ID trợ lý trên máy chủ'][index]}<input className={moduleField} value={draft[key] ?? ''} onChange={e => set(key, e.target.value)} /></label>)}
      <p className="text-xs text-ink-3">Model tùy chọn áp dụng cho trợ lý tích hợp sẵn. Kết nối ngoài dùng cấu hình model của máy chủ đó.</p>
      <label className="grid gap-2 text-sm">Máy chạy<select className={moduleField} value={draft.runtime} onChange={e => set('runtime', e.target.value)}>{data.runtimes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label className="grid gap-2 text-sm">Loại việc<select className={moduleField} value={draft.purpose} onChange={e => set('purpose', e.target.value as AgentConfig['purpose'])}><option value="planning">Lập kế hoạch</option><option value="writing">Viết nội dung</option><option value="quality">Kiểm định</option></select></label>
      <label className="grid gap-2 text-sm">Hướng dẫn hệ thống<textarea rows={10} className={moduleArea} value={draft.instructions} onChange={e => set('instructions', e.target.value)} /></label>
      <div className="flex flex-wrap gap-2" aria-label="Chèn biến">{['brand_kit', 'brief', 'service'].map(v => <Btn key={v} onClick={() => set('instructions', `${draft.instructions}\n{${v}}`)}>{`+ {${v}}`}</Btn>)}</div>
      {(['monthlyCostLimitUsd', 'monthlyBudgetUsd', 'runBudgetUsd', 'monthlyRunLimit', 'monthlyTokenLimit'] as const).map((key, i) => <label key={key} className="grid gap-2 text-sm">{['Hạn mức chi phí USD/tháng (0 = không giới hạn)', 'Trần giữ chỗ tháng USD (AgentRun)', 'Trần lượt USD (AgentRun)', 'Giới hạn lượt/tháng', 'Giới hạn token/tháng'][i]}<input className={moduleField} type="number" min={0} max={key === 'monthlyCostLimitUsd' ? 10_000 : undefined} step={key.endsWith('Usd') ? 'any' : 1} value={draft[key] ?? 0} onChange={e => set(key, Number(e.target.value))} /></label>)}
      <p className="text-xs text-ink-3">Trần USD chỉ hỗ trợ AgentRun; kết nối khác từ chối chạy khi đặt trần. Trần mỗi lượt không vượt trần máy chủ. Chi phí thiếu không được coi là miễn phí.</p>
      <label className="flex items-center gap-2 text-sm min-h-11"><input type="checkbox" checked={draft.enabled} onChange={e => set('enabled', e.target.checked)} />Bật trợ lý</label>
      {!parsed.success && <ul role="alert" className="text-xs text-warn">{parsed.error.issues.map((i, n) => <li key={n}>{i.path.join('.')}: {i.message}</li>)}</ul>}
      <div className="flex flex-wrap gap-2"><Btn kind="primary" disabled={!dirty || !parsed.success || busy} onClick={() => void perform(async () => { const saved = await saveAgentConfig(draft); setDraft(saved); setBaseline(saved); setNotice(`Đã lưu lúc ${new Date().toLocaleTimeString('vi-VN')}`) })}>Lưu cấu hình</Btn><Btn disabled={busy} onClick={() => void perform(async () => { const copy = await saveAgentConfig({ ...draft, id: undefined, name: `${draft.name} (bản sao)`, enabled: false }); setNotice(`Đã nhân bản: ${copy.name}`) })}>Nhân bản (tắt mặc định)</Btn></div>
      <h3 className="text-sm">Mặc định cho dịch vụ / giai đoạn</h3><label className="grid gap-2 text-sm">Mã dịch vụ (* = mọi dịch vụ)<input className={moduleField} value={service} onChange={e => setService(e.target.value)} /></label><label className="grid gap-2 text-sm">Giai đoạn<select className={moduleField} value={stage} onChange={e => setStage(e.target.value as typeof stage)}><option value="production">Sản xuất</option><option value="quality">Kiểm định</option></select></label><p className="text-xs">Hiện tại: {data.agents.find(a => a.id === data.agentDefaults?.[`${service}:${stage}`])?.name ?? 'Tự chọn'}</p><Btn disabled={busy || !agent.enabled} onClick={() => void perform(async () => { await setDefaultAgent({ agent: agent.id, service, stage }); setNotice('Đã cập nhật mặc định cho Chi tiết việc.') })}>Đặt làm mặc định</Btn><Btn disabled={busy} onClick={() => void perform(() => setDefaultAgent({ agent: '', service, stage }))}>Bỏ mặc định</Btn>
    </fieldset><AgentToolsPanel agents={[agent]} /></div>}
    {tab === 1 && <div className="grid gap-3 mt-4"><label className="grid gap-2 text-sm">Prompt mẫu<textarea className={moduleArea} rows={6} value={prompt} onChange={e => setPrompt(e.target.value)} /></label><p className="text-xs">Lượt thử thực thi thật qua máy chủ và quyền công cụ đã cấp; có thể phát sinh phí. Không có đơn: biến thương hiệu/dịch vụ sẽ ghi chưa có dữ liệu.</p><Btn disabled={busy || !agent.enabled || !prompt.trim() || !data.permissions.includes('work.manage')} onClick={() => { if (window.confirm('Chạy thử thật với quyền công cụ hiện tại? Có thể phát sinh chi phí nhà cung cấp.')) void perform(async () => { const result = await runAgent({ agent: agent.id, input: prompt }); setOutput(result.output || result.error); setNotice('Đã gửi lượt chạy. Xem chi phí được ghi nhận tại tab Chi phí; số liệu chưa có sẽ được đánh dấu thiếu.') }) }}>Xác nhận và chạy thử</Btn>{output && <pre className="whitespace-pre-wrap break-words text-sm">{output}</pre>}</div>}
    {tab === 2 && <ul className="grid gap-3 mt-4">{!ownRuns.length && <li>Chưa có lượt chạy.</li>}{ownRuns.map(r => <li key={r.id} className="border-b border-line pb-3 text-sm"><p>{new Date(r.createdAt).toLocaleString('vi-VN')} · {{ running: 'Đang chạy', completed: 'Hoàn tất', failed: 'Lỗi', canceled: 'Đã hủy' }[r.status]} · Đơn: {r.order ?? 'Không gắn đơn'}</p><p>{r.remoteCostUsd !== undefined ? `$${r.remoteCostUsd}` : r.cost ? `${r.cost.credits} credit (${r.cost.source === 'estimated' ? 'ước tính' : 'xác nhận'})` : 'Chi phí chưa xác nhận'}</p><details><summary>Kết quả / lỗi</summary><p className="whitespace-pre-wrap break-words">{r.output || r.error || 'Đang chờ'}</p></details></li>)}</ul>}
    {tab >= 5 && tab < 9 && <AgentImprovementPanel key={agent.id} agent={agent.id} tab={tab - 5} manage={canManage} />}
    {tab === 9 && <KnowledgeLibrary agentId={agent.id} />}
    {tab === 3 && <AgentMemoryPanel data={scoped} />}{tab === 4 && <AgentCostReport agent={agent.id} />}
  </DetailLayout>
}
