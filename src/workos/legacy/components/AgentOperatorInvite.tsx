import { generateTemporaryPassword } from '../lib/temporary-password'
import { useEffect, useState } from 'react'
import { inviteAgentOperator, listAgentOperators, setAgentOperator } from '@/workos/actions/operations'
import { getModules, type AgentConfig } from '@/workos/actions/modules'
import { Btn } from '../ui'
import { moduleField } from './ModuleWorkspace'
export function AgentOperatorInvite() {
  const [agents,setAgents] = useState<AgentConfig[]>([])
  const [operators,setOperators] = useState<Awaited<ReturnType<typeof listAgentOperators>>>([])
  const [name,setName] = useState(''), [email,setEmail] = useState(''), [password,setPassword] = useState(() => generateTemporaryPassword()), [agent,setAgent] = useState('')
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [done,setDone] = useState(false), [credential,setCredential] = useState('')
  useEffect(() => { void getModules().then(r => setAgents(r.agents)).catch(() => setError('Không tải được danh sách agent.')) }, [])
  useEffect(() => { void listAgentOperators().then(setOperators).catch(() => setError('Không tải được tài khoản người vận hành.')) }, [done])
  return <section className="grid gap-3 border-y border-line py-4"><h2 className="text-sm">Mời người vận hành agent</h2>{!done && <form className="grid grid-cols-2 max-md:grid-cols-1 gap-3" onSubmit={async e => { e.preventDefault(); if(busy) return; setBusy(true); setError(''); setDone(false); try { await inviteAgentOperator({name,email,password,agent}); setCredential(password); setPassword(generateTemporaryPassword()); setDone(true) } catch(e) { setError(e instanceof Error ? e.message : 'Không tạo được tài khoản.') } finally { setBusy(false) } }}>
    <label className="grid gap-1 text-[13px]">Tên người vận hành<input required minLength={2} className={moduleField} value={name} onChange={e=>setName(e.target.value)} /></label>
    <label className="grid gap-1 text-[13px]">Email người vận hành<input type="email" required className={moduleField} value={email} onChange={e=>setEmail(e.target.value)} /></label>
    <p className="text-xs text-ink-3">Mật khẩu tạm được tạo tự động và chỉ hiển thị sau khi tạo tài khoản.</p>
    <label className="grid gap-1 text-[13px]">Agent được phép xem<select required className={moduleField} value={agent} onChange={e=>setAgent(e.target.value)}><option value="">Chọn agent</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <Btn type="submit" kind="primary" disabled={busy}>{busy?'Đang tạo…':'Tạo tài khoản agent'}</Btn>
  </form>}{error&&<p role="alert" className="text-xs text-warn">{error}</p>}{done && <div className="grid gap-2"><p role="status" className="text-xs text-ok">Đã tạo tài khoản. Người vận hành đăng nhập tại cổng agent.</p>{credential && <><p className="text-sm">Mật khẩu tạm chỉ hiển thị lần này. Hãy chuyển riêng cho người vận hành.</p><output aria-label="Mật khẩu tạm" className="font-mono break-all select-all">{credential}</output><Btn onClick={() => setCredential('')}>Đã ghi lại</Btn></>}</div>}
  <ul className="divide-y divide-line">{operators.map(o => <li key={o.id} className="flex flex-wrap items-center gap-3 py-3 text-[13px]"><div className="min-w-0"><b>{o.name}</b><p className="text-xs text-ink-3 break-all">{o.email}</p></div><span>{agents.find(a=>a.id===o.agent)?.name??'Agent'} · {o.active?'Đang hoạt động':'Đã khóa'}</span><Btn size="s" className="ml-auto" disabled={busy} onClick={async()=>{setBusy(true);try{await setAgentOperator({id:o.id,active:!o.active});setOperators(await listAgentOperators())}catch(e){setError(e instanceof Error?e.message:'Không cập nhật được.')}finally{setBusy(false)}}}>{o.active?'Khóa':'Mở khóa'}</Btn></li>)}</ul></section>
}