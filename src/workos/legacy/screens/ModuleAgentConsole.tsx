import ProfileMenu from '../components/ProfileMenu'
import { runtimeLabels } from '@/workos/lib/runtime-config'
import { navigate } from '../router'
import { ModuleState, RefreshModules, useModules } from '../components/ModuleWorkspace'
import { Icon, when } from '../ui'
import { Btn } from '../ui'
import { useStore } from '../store'
import { useEffect, useState } from 'react'
import { getWorkforce, type WorkRequest } from '@/workos/actions/workforce'
import { logoutAppUser } from '@/workos/actions/appAuth'

const runLabels = { running: 'Đang chạy', completed: 'Hoàn tất', failed: 'Lỗi', canceled: 'Đã hủy' }
const purpose = { planning: 'Lập kế hoạch', writing: 'Soạn nội dung', quality: 'Kiểm tra chất lượng' }

/** Góc nhìn của chính agent: cấu hình, runtime, trạng thái và lịch sử chạy — chỉ đọc. */
export default function ModuleAgentConsole({ id }: { id?: string }) {
  const { data, error, busy, reload } = useModules()
  const { logout } = useStore()
  const [tasks,setTasks] = useState<WorkRequest[]>([])
  useEffect(() => { if(data?.portal !== 'agent') return; let active=true; const load=()=>getWorkforce().then(r=>{if(active)setTasks(r.requests)}).catch(()=>undefined); void load();const timer=setInterval(load,10000);return()=>{active=false;clearInterval(timer)} },[data?.portal])
  const a = id ? data?.agents.find(x => x.id === id) : data?.agents[0]
  const rt = a && data?.runtimes.find(r => r.id === a.runtime)
  const runs = data?.runs.filter(r => r.agent === a?.id) ?? []
  const blocked = !a ? '' : !a.enabled ? 'Agent đã bị tắt bởi admin.' : !rt ? 'Agent chưa gắn runtime.' : rt.status !== 'connected' ? `Runtime ${rt.name} đang ${rt.status === 'paused' ? 'tạm dừng' : 'chưa kết nối'} — agent không nhận việc.` : ''
  return <div className="min-h-dvh grid grid-cols-[240px_minmax(0,1fr)] max-md:grid-cols-1 bg-background">
    <aside className="bg-ink text-white/80 p-3 flex flex-col gap-1 max-md:hidden sticky top-0 h-dvh">
      <div className="flex items-center gap-2 px-2 pb-3 pt-1"><span className="size-6 rounded-r bg-accent text-white grid place-items-center"><Icon name="spark" size={14} /></span><div><p className="text-sm font-medium text-white leading-tight">Agent runtime</p><p className="text-xs text-white/50 font-mono">góc nhìn agent</p></div></div>
      {data?.agents.map(x => { const n = data.runs.filter(r => r.agent === x.id && r.status === 'running').length; return <a key={x.id} href={`#/agent/${x.id}`} className={`flex items-center gap-2 min-h-9 px-2 rounded-r text-[13px] ${x.id === a?.id ? 'bg-white/10 text-white' : 'hover:bg-white/5'}`}><span className={`size-1.5 rounded-full ${!x.enabled ? 'bg-white/30' : n ? 'bg-ok' : 'bg-white/40'}`} />{x.name}{n > 0 && <span className="ml-auto font-mono text-xs text-white/50">{n}</span>}</a> })}
      <div className="flex-1" />
      {data?.portal === 'staff' && <button type="button" onClick={() => navigate('/admin/trung-tam-agent')} className="text-left text-[13px] text-white/60 hover:text-white min-h-9 px-2">← Về cổng studio</button>}
    </aside>
    <main className="min-w-0">
      <div className="md:hidden flex gap-1 overflow-x-auto p-2 border-b border-line no-scrollbar">{data?.portal === 'staff' && <a href="#/admin/trung-tam-agent" className="whitespace-nowrap text-[13px] px-2.5 min-h-9 inline-flex items-center text-ink-3">← Studio</a>}{data?.agents.map(x => <a key={x.id} href={`#/agent/${x.id}`} className={`whitespace-nowrap text-[13px] px-2.5 min-h-9 inline-flex items-center rounded-r ${x.id === a?.id ? 'bg-ink text-white' : 'text-ink-2'}`}>{x.name}</a>)}</div>
      <div className="max-w-[1000px] mx-auto px-6 max-md:px-4 py-6 grid gap-5">
        <div className="flex justify-end gap-2"><ProfileMenu /><Btn onClick={async () => { await logoutAppUser(); logout(); navigate('/agent/dang-nhap') }}>Đăng xuất</Btn></div>
        <ModuleState error={error} busy={busy} loading={!data} onRetry={() => void reload().catch(() => undefined)} />
        {data && !a && <p className="text-[13px] text-ink-3">Chưa có agent. Thêm agent ở mục Runtime & agent.</p>}
        {a && <>
          <div className="flex items-start gap-3"><div className="flex-1 min-w-0"><h1 className="text-xl">{a.name}</h1><p className="text-[13px] text-ink-3">{[a.role, purpose[a.purpose]].filter(Boolean).join(' · ')}</p></div><RefreshModules reload={reload} /></div>
          {blocked ? <p role="alert" className="text-[13px] text-warn bg-warn/10 p-3 rounded-r">{blocked}</p> : <p className="text-[13px] text-ok">Sẵn sàng nhận việc.</p>}
          <dl className="grid grid-cols-3 max-md:grid-cols-1 gap-3 text-[13px] [&>div]:border [&>div]:border-line [&>div]:rounded-r2 [&>div]:p-3">
            <div><dt className="text-xs text-ink-3">Runtime</dt><dd>{rt ? `${rt.name} · ${runtimeLabels[rt.kind]}` : '—'}</dd></div>
            <div><dt className="text-xs text-ink-3">ID agent trên runtime</dt><dd className="font-mono break-all">{a.remoteAgentId || rt?.remoteAgentId || (rt?.kind === 'lovable' ? 'Không cần' : '—')}</dd></div>
            <div><dt className="text-xs text-ink-3">Lượt chạy</dt><dd>{runs.length} · {runs.filter(r => r.status === 'completed').length} hoàn tất</dd></div>
          </dl>
          {(a.skills?.length ?? 0) > 0 && <div className="flex flex-wrap gap-1">{a.skills?.map(k => <span key={k} className="text-xs border border-line rounded-full px-2 py-0.5">{k}</span>)}</div>}
          <section className="grid gap-2"><h2 className="text-sm">Chỉ dẫn agent nhận được</h2><pre className="text-[13px] whitespace-pre-wrap break-words bg-soft rounded-r2 p-3 font-mono">{a.instructions}</pre></section>
          {data?.portal === 'agent' && <section className="grid gap-2"><h2 className="text-sm">Công việc được giao</h2>{tasks.filter(t=>t.agent===a.id).length===0?<p className="text-xs text-ink-3">Chưa có công việc được giao.</p>:<ul className="divide-y divide-line">{tasks.filter(t=>t.agent===a.id).map(t=><li key={t.id} className="py-3 grid gap-2"><b className="text-[13px] break-words">{t.title}</b><span className="text-xs text-ink-3">{t.status}</span><p className="text-[13px] whitespace-pre-wrap break-words">{t.brief}</p>{t.guidance.map((g,i)=><p key={i} className="text-[13px] break-words">{g.text}</p>)}</li>)}</ul>}</section>}
          <section className="grid gap-2"><h2 className="text-sm">Nhật ký chạy</h2><ul className="divide-y divide-line border-y border-line">{runs.map(r => <li key={r.id} className="py-3 grid gap-1"><div className="flex gap-2 text-xs text-ink-3"><span>{when(Date.parse(r.createdAt))}</span><span>· {runLabels[r.status]}</span></div><p className="text-[13px] whitespace-pre-wrap line-clamp-3">{r.input}</p>{r.output && <details><summary className="cursor-pointer text-[13px] text-accent">Kết quả</summary><p className="mt-2 text-[13px] whitespace-pre-wrap break-words">{r.output}</p></details>}{r.error && <p className="text-[13px] text-warn">{r.error}</p>}</li>)}</ul>{runs.length === 0 && <p className="text-[13px] text-ink-3">Chưa có lượt chạy.</p>}</section>
        </>}
      </div>
    </main>
  </div>
}
