import { useState } from 'react'
import { cancelAgentRun, checkRuntime, testAgentConnection, testRuntimeConnection, runAgent, saveAgentConfig, saveRuntime, setRuntimeState, type AgentConfig, type RuntimeConfig } from '@/workos/actions/modules'
import { agentUsage, uptime } from '@/workos/lib/modules'
import { runtimeKinds, runtimeLabels, type RuntimeKind } from '@/workos/lib/runtime-config'
import { moduleArea, moduleField, ModuleState, RefreshModules, useModules } from '../../components/ModuleWorkspace'
import { Btn, Empty, Icon, Modal, Page, PageHead, when } from '../../ui'
import { AgentMemoryPanel } from '../../components/AgentMemoryPanel'
import { AgentToolsPanel } from '../../components/AgentToolsPanel'

const skillLibrary = ['Viết content', 'SEO', 'Kiểm tra thương hiệu', 'Lập kế hoạch', 'Tóm tắt brief', 'Dịch Anh–Việt', 'Phân tích đối thủ', 'Kịch bản video', 'Chăm sóc khách hàng', 'Kiểm tra chính tả']
const pct = (v: number | null) => v === null ? '—' : `${Math.round(v * 100)}%`
const runLabels = { running: 'Đang chạy', completed: 'Hoàn tất', failed: 'Lỗi', canceled: 'Đã hủy' }
export default function ModuleAgents({ runtime = false }: { runtime?: boolean }) {
  const { data, error, busy, perform, reload } = useModules()
  const [canceling, setCanceling] = useState('')
  async function cancelRun(id: string) { if (canceling) return; setCanceling(id); try { const result = await cancelAgentRun(id); await reload(); setNotice(result.remoteStopped ? 'Đã hủy lượt chạy.' : 'Đã bỏ kết quả tại Studio; cần dừng trên máy agent.') } catch (e) { setNotice(e instanceof Error ? e.message : 'Không hủy được.') } finally { setCanceling('') } }
  const [runtimeForm, setRuntimeForm] = useState(false)
  const [runtimeName, setRuntimeName] = useState('')
  const [runtimeId, setRuntimeId] = useState('')
  const [runtimeKind, setRuntimeKind] = useState<RuntimeKind>('lovable')
  const [notice, setNotice] = useState('')
  const [gatewayUrl, setGatewayUrl] = useState('')
  const [port, setPort] = useState('')
  const [endpoint, setEndpoint] = useState('/v1/chat/completions')
  const [testEndpoint, setTestEndpoint] = useState('/v1/models')
  const [token, setToken] = useState('')
  const [hasToken, setHasToken] = useState(false)
  const [testResult, setTestResult] = useState('')
  function openRuntime(r?: RuntimeConfig) { setRuntimeId(r?.id ?? ''); setRuntimeName(r?.name ?? ''); setRuntimeKind(r?.kind ?? 'lovable'); setGatewayUrl(r?.gatewayUrl ?? ''); setPort(r?.port ? String(r.port) : ''); setEndpoint(r?.endpoint ?? '/v1/chat/completions'); setTestEndpoint(r?.testEndpoint ?? (r && r.kind !== 'openclaw' ? '/api/runtimes' : '/v1/models')); setToken(''); setHasToken(Boolean(r?.hasToken)); setTestResult(''); setRuntimeForm(true) }
  function closeRuntime() { setToken(''); setRuntimeForm(false) }
  const runtimeDraft = () => ({ id: runtimeId || undefined, name: runtimeName, kind: runtimeKind, gatewayUrl: gatewayUrl || undefined, port: port ? Number(port) : undefined, endpoint: runtimeKind === 'openclaw' ? endpoint : undefined, testEndpoint, token: token || undefined })
  const [edit, setEdit] = useState<Partial<AgentConfig> | null>(null)
  const [agentId, setAgentId] = useState('')
  const [agentTest, setAgentTest] = useState('')
  const [skillsText, setSkillsText] = useState('')
  function openAgent(a: Partial<AgentConfig>) { setEdit({ ...a, remoteAgentId: a.remoteAgentId || data?.runtimes.find(r => r.id === a.runtime)?.remoteAgentId || '' }); setSkillsText((a.skills ?? []).join(', ')); setAgentTest('') }
  const [input, setInput] = useState('')
  const [orderCode, setOrderCode] = useState('')
  const [output, setOutput] = useState('')
  const canConfigure = data?.permissions.includes('agents.manage')
  const canStop = data?.permissions.includes('agents.emergency')
  const canRun = data?.permissions.includes('work.manage')
  const running = data?.runs.filter(r => r.status === 'running').length ?? 0
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const monthRuns = data?.runs.filter(r => Date.parse(r.createdAt) >= monthStart) ?? []
  const finished = monthRuns.filter(r => r.status === 'completed' || r.status === 'failed')
  const stats = [['Runtime hoạt động', `${data?.runtimes.filter(r => r.status === 'connected').length ?? 0}/${data?.runtimes.length ?? 0}`], ['Agent đang bật', `${data?.agents.filter(a => a.enabled).length ?? 0}/${data?.agents.length ?? 0}`], ['Lượt chạy tháng này', String(monthRuns.length)], ['Tỷ lệ thành công', pct(finished.length ? finished.filter(r => r.status === 'completed').length / finished.length : null)], ['Token ghi nhận', (monthRuns.reduce((a, r) => a + (r.tokens ?? 0), 0)).toLocaleString('vi-VN')]]
  async function checkAll() { if (!data) return; let ok = 0; for (const r of data.runtimes) { const res = await checkRuntime(r.id).catch(() => ({ ok: false })); if (res.ok) ok++ } return { message: `Đã kiểm tra ${data.runtimes.length} runtime: ${ok} kết nối tốt.` } }
  return <Page max={1280}>
    <PageHead title={runtime ? 'Runtime & agent' : 'Trung tâm agent'} sub={`${data?.agents.length ?? 0} agent · ${running} lượt đang chạy`} end={<><RefreshModules reload={reload} />{runtime && canConfigure && <Btn kind="primary" onClick={() => openRuntime()}><Icon name="plus" />Thêm runtime</Btn>}</>} />
    <ModuleState error={error} busy={busy} loading={!data} />
    <dl className="grid grid-cols-5 max-lg:grid-cols-3 max-sm:grid-cols-2 gap-3">{stats.map(([k, v]) => <div key={k} className="border border-line rounded-r2 p-3"><dt className="text-xs text-ink-3">{k}</dt><dd className="text-lg font-mono">{v}</dd></div>)}</dl>
    {data?.runs.some(r => r.status === 'failed' && Date.parse(r.createdAt) > Date.now() - 86400000) && <p className="text-[13px] text-warn">Có lượt chạy lỗi trong 24 giờ qua — xem Lịch sử chạy bên dưới.</p>}
    {notice && <p role="status" className="text-[13px] text-ink-2">{notice}</p>}
    {runtime && <section className="grid gap-3"><div className="flex items-center gap-3"><h2 className="text-sm">Runtime</h2>{canConfigure && (data?.runtimes.length ?? 0) > 0 && <Btn size="s" className="ml-auto" disabled={busy} onClick={() => void perform(checkAll, result => setNotice(result?.message ?? ''))}><Icon name="pulse" />Kiểm tra tất cả</Btn>}</div><ul className="grid grid-cols-2 max-md:grid-cols-1 gap-3">{data?.runtimes.map(r => <li key={r.id} className="border border-line rounded-r2 p-4 grid gap-3"><div className="flex items-center gap-2"><Icon name="pulse" /><h3 className="text-sm flex-1 break-words min-w-0">{r.name}</h3><span className="text-xs text-ink-3">{r.status === 'connected' ? 'Hoạt động' : r.status === 'paused' ? 'Tạm dừng' : 'Chưa kết nối'}</span></div><p className="text-xs text-ink-3 break-words">{runtimeLabels[r.kind]} · {data.agents.filter(a => a.runtime === r.id).length} agent{r.gatewayUrl && ` · ${r.gatewayUrl}${r.port ? `:${r.port}` : ''}`}</p>{(r.checks?.length ?? 0) > 0 && <div className="grid gap-1"><div className="flex items-end gap-0.5 h-5" aria-label="Lịch sử kết nối">{r.checks?.map((c, i) => <span key={i} title={`${new Date(c.at).toLocaleString('vi-VN')} · ${c.ms}ms`} className={`w-1.5 rounded-sm ${c.ok ? 'bg-ok' : 'bg-warn'}`} style={{ height: c.ok ? '100%' : '50%' }} />)}</div><p className="text-xs text-ink-3">Kiểm tra thành công {pct(uptime(r.checks))} · độ trễ {r.latencyMs ?? '—'}ms · {(r.checks?.length ?? 0)} lần kiểm tra gần nhất</p></div>}{r.connectionMessage && <p className="text-xs text-ink-2">{r.connectionMessage}{r.checkedAt && ` · ${when(Date.parse(r.checkedAt))}`}</p>}<div className="flex gap-2 flex-wrap">{canConfigure && <><Btn disabled={busy} onClick={() => openRuntime(r)}>Cấu hình</Btn><Btn disabled={busy} onClick={() => void perform(() => checkRuntime(r.id), result => setNotice(result.message))}>Kiểm tra kết nối</Btn></>}{canStop && r.status !== 'disconnected' && <Btn disabled={busy} onClick={() => void perform(() => setRuntimeState({ id: r.id, status: r.status === 'connected' ? 'paused' : 'connected' }), result => setNotice(result.remoteStopped ? '' : 'Studio đã dừng nhận việc; anh cần kiểm tra và dừng trên máy agent.'))}>{r.status === 'connected' ? 'Dừng nhận việc' : 'Cho chạy lại'}</Btn>}</div></li>)}</ul>{data?.runtimes.length === 0 && <Empty text="Chưa có runtime." />}</section>}
    <section className="grid gap-3"><div className="flex gap-3 items-center"><h2 className="text-sm">Agent</h2>{runtime && canConfigure && <Btn className="ml-auto" onClick={() => openAgent({ name: '', role: '', remoteAgentId: '', skills: [], instructions: '', runtime: data?.runtimes[0]?.id ?? '', purpose: 'planning', enabled: true })}><Icon name="plus" />Thêm agent</Btn>}</div>
      <ul className="grid grid-cols-2 max-lg:grid-cols-1 gap-3">{data?.agents.map(a => <li key={a.id} className="border border-line rounded-r2 p-4 grid gap-3"><div className="flex gap-2 items-center"><Icon name="spark" /><h3 className="text-sm flex-1">{a.name}{a.role && <span className="text-xs text-ink-3 font-normal"> · {a.role}</span>}</h3><span className="text-xs text-ink-3">{a.enabled ? 'Bật' : 'Tắt'}</span></div><p className="text-[13px] text-ink-2 whitespace-pre-wrap line-clamp-3">{a.instructions}</p><p className="text-xs text-ink-3">{data.runtimes.find(r => r.id === a.runtime)?.name ?? 'Chưa chọn runtime'}{a.remoteAgentId && ` · ID ${a.remoteAgentId}`} · {a.purpose === 'planning' ? 'Lập kế hoạch' : a.purpose === 'writing' ? 'Soạn nội dung' : 'Kiểm tra chất lượng'}</p>{(() => { const u = data.usage?.[a.id] ?? agentUsage(data.runs, a.id); const lim = a.monthlyRunLimit || 0; const tl = a.monthlyTokenLimit || 0; return <div className="grid gap-1.5 text-xs text-ink-3"><p>Tháng này: {u.runs}{lim ? `/${lim}` : ''} lượt · {u.tokens.toLocaleString('vi-VN')}{tl ? `/${tl.toLocaleString('vi-VN')}` : ''} token · thành công {pct(u.successRate)}{u.avgMs !== null && ` · TB ${Math.round(u.avgMs / 1000)}s`}</p>{(lim || tl) ? <div className="h-1.5 rounded-full bg-soft overflow-hidden"><div className={`h-full ${Math.max(lim ? u.runs / lim : 0, tl ? u.tokens / tl : 0) >= .9 ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${Math.min(100, Math.max(lim ? u.runs / lim : 0, tl ? u.tokens / tl : 0) * 100)}%` }} /></div> : null}</div> })()}{(a.skills?.length ?? 0) > 0 && <p className="flex flex-wrap gap-1">{a.skills?.map(k => <span key={k} className="text-xs border border-line rounded-full px-2 py-0.5">{k}</span>)}</p>}<div className="flex flex-wrap gap-2">{canRun && <Btn disabled={!a.enabled || busy || data.runtimes.find(r => r.id === a.runtime)?.status !== 'connected'} onClick={() => { setAgentId(a.id); setOutput('') }}>Chạy việc</Btn>}{canConfigure && <Btn disabled={busy} onClick={() => void perform(() => testAgentConnection({ runtime: a.runtime, remoteAgentId: a.remoteAgentId ?? '' }), result => setNotice(result.message))}><Icon name="pulse" />Kiểm tra agent</Btn>}{runtime && canConfigure && <Btn onClick={() => openAgent(a)}>Cấu hình</Btn>}</div></li>)}</ul>{data?.agents.length === 0 && <Empty text="Chưa có agent." cta={canConfigure && <a className="text-accent" href="#/admin/agent">Thêm runtime và agent</a>} />}
    </section>
    <section className="grid gap-3"><h2 className="text-sm">Lịch sử chạy</h2><ul className="divide-y divide-line border-y border-line">{data?.runs.map(r => <li key={r.id} className="py-4 grid gap-2"><div className="flex gap-2 flex-wrap items-center"><b className="text-[13px]">{r.agentName}</b><span className="text-xs text-ink-3">{when(Date.parse(r.createdAt))} · {runLabels[r.status]}{r.completedAt && ` · ${Math.round((Date.parse(r.completedAt) - Date.parse(r.createdAt)) / 1000)}s`}{r.tokens ? ` · ${r.usage?.source === 'provider' ? '' : '~'}${r.tokens.toLocaleString('vi-VN')} token (${r.usage?.source === 'provider' ? 'nhà cung cấp' : 'ước tính'})` : ''}</span>{r.status === 'running' && canStop && <Btn size="s" className="ml-auto" disabled={Boolean(canceling)} onClick={() => void cancelRun(r.id)}>Hủy lượt chạy</Btn>}</div><p className="text-[13px] text-ink-2 whitespace-pre-wrap">{r.input}</p>{r.output && <details><summary className="cursor-pointer text-[13px] text-accent">Kết quả</summary><p className="mt-3 text-[13px] whitespace-pre-wrap break-words">{r.output}</p></details>}{r.status === 'canceled' && r.remoteStopped === false && <p className="text-xs text-warn">Chưa xác nhận dừng trên máy agent.</p>}{r.error && <p className="text-[13px] text-warn">{r.error}</p>}</li>)}</ul>{data?.runs.length === 0 && <Empty text="Chưa có lượt chạy." />}</section>
    {data?.permissions.includes('agents.read') && <><AgentToolsPanel agents={data.agents} /><AgentMemoryPanel data={data} /></>}
    {runtime && <section className="grid gap-3"><h2 className="text-sm">Nhật ký thay đổi</h2><ul className="divide-y divide-line text-[13px]">{data?.audit.map(a => <li key={a.id} className="py-2"><span className="text-xs text-ink-3 mr-3">{when(Date.parse(a.createdAt))}</span>{a.text}</li>)}</ul></section>}
    {runtimeForm && <Modal wide title={runtimeId ? 'Cấu hình runtime' : 'Thêm runtime'} onClose={closeRuntime}>
      <p className="text-xs text-ink-3">Runtime chỉ là kết nối hạ tầng. Tên, vai trò, ID agent, chỉ dẫn và kỹ năng được cấu hình ở phần Agent.</p>
      <label className="grid gap-2 text-[13px]">Tên runtime<input className={moduleField} value={runtimeName} onChange={e => setRuntimeName(e.target.value)} /></label>
      <label className="grid gap-2 text-[13px]">Nền tảng<select aria-label="Nền tảng" className={moduleField} value={runtimeKind} onChange={e => { const kind = e.target.value as RuntimeKind; setRuntimeKind(kind); setTestEndpoint(kind === 'openclaw' ? '/v1/models' : '/api/runtimes'); setToken(''); setTestResult('') }}>{runtimeKinds.map(kind => <option key={kind} value={kind}>{runtimeLabels[kind]}</option>)}</select></label>
      {runtimeKind !== 'lovable' && <>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
          <label className="grid gap-2 text-[13px]">URL máy chủ / Gateway<input type="url" autoComplete="off" className={moduleField} value={gatewayUrl} placeholder="https://gateway.ten-mien-cua-anh.vn" onChange={e => { setGatewayUrl(e.target.value); setTestResult('') }} /></label>
          <label className="grid gap-2 text-[13px]">Cổng (port)<input type="number" min={1} max={65535} placeholder="443" className={moduleField} value={port} onChange={e => { setPort(e.target.value); setTestResult('') }} /></label>
        </div>
        <label className="grid gap-2 text-[13px]">API Token / Secret key<input type="password" autoComplete="new-password" className={moduleField} value={token} placeholder={hasToken ? 'Đã lưu khóa bảo mật · để trống để giữ nguyên' : 'Nhập khóa kết nối Gateway'} onChange={e => { setToken(e.target.value); setTestResult('') }} /></label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {runtimeKind === 'openclaw' && <label className="grid gap-2 text-[13px]">Endpoint chạy agent<input className={moduleField} value={endpoint} onChange={e => { setEndpoint(e.target.value); setTestResult('') }} /></label>}
          <label className="grid gap-2 text-[13px]">Endpoint kiểm tra<input className={moduleField} value={testEndpoint} onChange={e => { setTestEndpoint(e.target.value); setTestResult('') }} /></label>
        </div>
        <a className="text-xs text-accent" href={runtimeKind === 'openclaw' ? 'https://docs.openclaw.ai/gateway/openai-http-api' : 'https://github.com/clawboo/clawboo#readme'} target="_blank" rel="noreferrer">Tài liệu kết nối ↗</a>
      </>}
      <ModuleState error={error} busy={busy} loading={false} />
      {testResult && <p role="status" className="text-[13px] text-ink-2 break-words">{testResult}</p>}
      <div className="flex gap-2 flex-wrap">
        {runtimeKind !== 'lovable' && <Btn disabled={busy || !gatewayUrl.trim() || (!token && !hasToken)} onClick={() => void perform(() => testRuntimeConnection(runtimeDraft()), result => setTestResult(result.message))}><Icon name="pulse" />Kiểm tra kết nối</Btn>}
        <Btn kind="primary" disabled={busy || runtimeName.trim().length < 2 || (runtimeKind !== 'lovable' && (!gatewayUrl.trim() || (!token && !hasToken)))} onClick={() => void perform(() => saveRuntime(runtimeDraft()), closeRuntime)}>Lưu runtime</Btn>
      </div>
    </Modal>}
    {edit && (() => { const rt = data?.runtimes.find(r => r.id === edit.runtime); const external = Boolean(rt && rt.kind !== 'lovable'); return <Modal wide title={edit.id ? 'Cấu hình agent' : 'Thêm agent'} onClose={() => { setEdit(null); setAgentTest('') }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="grid gap-2 text-[13px]">Tên agent<input className={moduleField} value={edit.name ?? ''} onChange={e => setEdit({ ...edit, name: e.target.value })} /></label>
        <label className="grid gap-2 text-[13px]">Vai trò<input className={moduleField} placeholder="VD: Điều phối dự án" value={edit.role ?? ''} onChange={e => setEdit({ ...edit, role: e.target.value })} /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="grid gap-2 text-[13px]">Runtime thực thi<select aria-label="Runtime thực thi" className={moduleField} value={edit.runtime ?? ''} onChange={e => { setEdit({ ...edit, runtime: e.target.value }); setAgentTest('') }}><option value="">Chọn runtime</option>{data?.runtimes.map(r => <option key={r.id} value={r.id}>{r.name} · {runtimeLabels[r.kind]}</option>)}</select></label>
        <label className="grid gap-2 text-[13px]">Loại việc<select className={moduleField} value={edit.purpose ?? 'planning'} onChange={e => setEdit({ ...edit, purpose: e.target.value as AgentConfig['purpose'] })}><option value="planning">Lập kế hoạch</option><option value="writing">Soạn nội dung</option><option value="quality">Kiểm tra chất lượng</option></select></label>
      </div>
      {external && <label className="grid gap-2 text-[13px]">ID agent trên {rt && runtimeLabels[rt.kind]}<input className={moduleField} placeholder="VD: main" value={edit.remoteAgentId ?? ''} onChange={e => { setEdit({ ...edit, remoteAgentId: e.target.value }); setAgentTest('') }} /></label>}
      <label className="grid gap-2 text-[13px]">Prompt / chỉ dẫn cho agent<textarea rows={5} className={moduleArea} value={edit.instructions ?? ''} onChange={e => setEdit({ ...edit, instructions: e.target.value })} /></label>
      <label className="grid gap-2 text-[13px]">Kỹ năng (cách nhau bằng dấu phẩy)<input className={moduleField} placeholder="VD: viết content, SEO, kiểm tra thương hiệu" value={skillsText} onChange={e => { setSkillsText(e.target.value); setEdit({ ...edit, skills: e.target.value.split(',').map(x => x.trim()).filter(Boolean) }) }} /></label>
      <p className="text-xs text-ink-3">Kỹ năng nghiệp vụ</p>
      <div className="flex flex-wrap gap-1.5" aria-label="Nhãn kỹ năng nghiệp vụ">{skillLibrary.map(k => { const on = edit.skills?.includes(k); return <button key={k} type="button" onClick={() => { const next = on ? (edit.skills ?? []).filter(x => x !== k) : [...(edit.skills ?? []), k]; setEdit({ ...edit, skills: next }); setSkillsText(next.join(', ')) }} className={`text-xs rounded-full px-2.5 py-1 border ${on ? 'border-accent bg-accent/10 text-accent-ink' : 'border-line text-ink-2 hover:border-ink/30'}`}>{on ? '✓ ' : '+ '}{k}</button> })}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="grid gap-2 text-[13px]">Hạn mức lượt chạy / tháng (0 = không giới hạn)<input type="number" min={0} className={moduleField} value={edit.monthlyRunLimit ?? 0} onChange={e => setEdit({ ...edit, monthlyRunLimit: Math.max(0, Number(e.target.value) || 0) })} /></label>
        <label className="grid gap-2 text-[13px]">Hạn mức token / tháng (0 = không giới hạn)<input type="number" min={0} step={1000} className={moduleField} value={edit.monthlyTokenLimit ?? 0} onChange={e => setEdit({ ...edit, monthlyTokenLimit: Math.max(0, Number(e.target.value) || 0) })} /></label>
      </div>
      {(edit.promptHistory?.length ?? 0) > 0 && <details className="text-[13px]"><summary className="cursor-pointer text-accent">Lịch sử prompt ({edit.promptHistory?.length})</summary><ul className="divide-y divide-line">{edit.promptHistory?.slice().reverse().map((p, i) => <li key={i} className="py-3 grid gap-2"><span className="text-xs text-ink-3">{new Date(p.at).toLocaleString('vi-VN')}</span><p className="whitespace-pre-wrap break-words">{p.instructions}</p><Btn size="s" onClick={() => setEdit({ ...edit, instructions: p.instructions })}>Dùng lại prompt</Btn></li>)}</ul></details>}
      <label className="flex gap-2 text-[13px]"><input type="checkbox" checked={edit.enabled ?? true} onChange={e => setEdit({ ...edit, enabled: e.target.checked })} />Bật agent</label>
      <ModuleState error={error} busy={busy} loading={false} />
      {agentTest && <p role="status" className="text-[13px] text-ink-2 break-words">{agentTest}</p>}
      <div className="flex gap-2 flex-wrap">
        {external && <Btn disabled={busy || !edit.remoteAgentId?.trim()} onClick={() => void perform(() => testAgentConnection({ runtime: edit.runtime ?? '', remoteAgentId: edit.remoteAgentId ?? '' }), result => setAgentTest(result.message))}><Icon name="pulse" />Kiểm tra agent</Btn>}
        <Btn kind="primary" disabled={busy || (edit.name?.trim().length ?? 0) < 2 || !edit.runtime || !edit.instructions?.trim() || (external && !edit.remoteAgentId?.trim())} onClick={() => void perform(() => saveAgentConfig(edit), () => { setEdit(null); setAgentTest('') })}>Lưu agent</Btn>
      </div>
    </Modal> })()}
    {agentId && <Modal wide title={`Chạy việc · ${data?.agents.find(a => a.id === agentId)?.name ?? ''}`} onClose={() => setAgentId('')}><label className="grid gap-2 text-[13px]">Mã đơn hàng<input className={moduleField} maxLength={80} value={orderCode} onChange={e => setOrderCode(e.target.value)} /></label><label className="grid gap-2 text-[13px]">Nội dung công việc<textarea rows={6} className={moduleArea} value={input} onChange={e => setInput(e.target.value)} /></label><ModuleState error={error} busy={busy} loading={false} />{output && <p className="text-[13px] whitespace-pre-wrap">{output}</p>}<Btn kind="primary" disabled={busy || !input.trim()} onClick={() => void perform(() => runAgent({ agent: agentId, input, orderCode: orderCode || undefined }), result => setOutput(result.output || result.error))}>{busy ? 'Đang chạy…' : 'Chạy agent'}</Btn></Modal>}
  </Page>
}