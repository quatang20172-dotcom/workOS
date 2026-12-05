import ProfileMenu from '../components/ProfileMenu'
import { useCallback, useEffect, useState } from 'react'
import { getShopPortal, shopUpdateLead } from '@/workos/actions/modules'
import type { Lead } from '@/workos/lib/modules'
import { navigate } from '../router'
import { useStore } from '../store'
import { logoutAppUser } from '@/workos/actions/appAuth'
import { Btn, Icon, when } from '../ui'
import { moduleArea, ModuleState } from '../components/ModuleWorkspace'

type Portal = Awaited<ReturnType<typeof getShopPortal>>
const label = { new: 'Cần gọi', contacted: 'Đã liên hệ', won: 'Chốt được', lost: 'Không thành' } as const

/** Cổng nhân viên của shop: nhận lead do agent chuyển, gọi lại người mua, cập nhật kết quả. Mobile-first. */
export default function ModuleShopStaff() {
  const { logout } = useStore()
  const [data, setData] = useState<Portal | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const load = useCallback(() => getShopPortal().then(r => { setData(r); setError('') }).catch(e => setError(e instanceof Error ? e.message : 'Không tải được dữ liệu.')), [])
  useEffect(() => { void load(); const t = setInterval(() => void load(), 15000); return () => clearInterval(t) }, [load])
  if (!data) return <div className="min-h-dvh grid place-items-center p-6"><div className="w-full max-w-sm grid gap-3">
    <h1 className="text-xl">Cổng nhân viên shop</h1>
    <p className="text-[13px] text-ink-3">Nhận lead từ trợ lý bán hàng và gọi lại người mua. Đăng nhập bằng email chủ shop đã thêm cho bạn.</p>
    {error && <p role="alert" className="text-[13px] text-warn bg-warn/10 p-3 rounded-r">{error}</p>}
    {!error && <p role="status" className="text-xs text-ink-3">Đang tải…</p>}
    <Btn kind="primary" onClick={() => void load()}>Thử lại</Btn><Btn onClick={async () => { await logoutAppUser(); logout(); navigate('/nv') }}>Đổi tài khoản</Btn>
    <a href="#/" className="text-[13px] text-ink-3">Về trang chủ</a>
  </div></div>
  const l = data.leads.find(x => x.id === open)
  const list = [...data.leads].sort((x, y) => (x.status === 'new' ? 0 : 1) - (y.status === 'new' ? 0 : 1) || Date.parse(y.createdAt) - Date.parse(x.createdAt))
  const save = async (p: Pick<Lead, 'status' | 'note'>) => { if (!l) return; setBusy(true); try { await shopUpdateLead({ id: l.id, ...p }); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.') } finally { setBusy(false) } }
  return <div className="min-h-dvh max-w-[560px] mx-auto">
    <header className="h-14 px-4 border-b border-line flex items-center gap-2 sticky top-0 bg-background z-10">
      {l ? <button type="button" onClick={() => setOpen(null)} aria-label="Quay lại" className="size-10 -ml-2 grid place-items-center"><Icon name="arrow" className="rotate-180" /></button> : <span className="size-7 rounded-r bg-ink text-white grid place-items-center"><Icon name="user" size={14} /></span>}
      <div className="min-w-0"><p className="text-sm font-medium leading-tight truncate">{l ? l.name : data.me.name}</p><p className="text-xs text-ink-3">{data.shop}</p></div>
      <ProfileMenu />
      {!l && <button type="button" onClick={() => { void logoutAppUser().finally(() => { logout(); navigate('/nv') }) }} className="ml-auto text-[13px] text-ink-3 min-h-10">Đăng xuất</button>}
    </header>
    <main className="p-4 grid gap-3">
      <ModuleState error={error} busy={busy} loading={false} />
      {l ? <LeadView key={l.id} l={l} busy={busy} onSave={save} /> : <>
        <div className="grid grid-cols-3 border border-line rounded-r2 divide-x divide-line text-center [&>div]:p-3">
          {(['new', 'contacted', 'won'] as const).map(s => <div key={s}><p className="text-xl font-mono">{data.leads.filter(x => x.status === s).length}</p><p className="text-xs text-ink-3">{label[s]}</p></div>)}
        </div>
        <ul className="grid gap-2">{list.map(x => <li key={x.id}><button type="button" onClick={() => setOpen(x.id)} className="w-full text-left border border-line rounded-r2 p-3 grid gap-1 hover:border-accent"><div className="flex gap-2 items-center"><b className="text-[13px] flex-1 truncate">{x.name}</b><span className={`text-xs ${x.status === 'new' ? 'text-accent' : 'text-ink-3'}`}>{label[x.status]}</span></div><p className="text-xs text-ink-3 line-clamp-2">{x.need}</p><p className="text-xs text-ink-3">{when(Date.parse(x.createdAt))}</p></button></li>)}</ul>
        {data.leads.length === 0 && <p className="text-[13px] text-ink-3 text-center py-10">Chưa có lead nào được chia cho bạn.</p>}
      </>}
    </main>
  </div>
}

function LeadView({ l, busy, onSave }: { l: Lead; busy: boolean; onSave: (p: Pick<Lead, 'status' | 'note'>) => Promise<void> }) {
  const [note, setNote] = useState(l.note)
  return <div className="grid gap-4">
    <a href={`tel:${l.phone}`} className="h-12 rounded-r2 bg-accent text-white grid place-items-center text-[15px] font-medium">Gọi {l.phone}</a>
    <div className="grid gap-1"><p className="text-xs text-ink-3">Nhu cầu</p><p className="text-[13px] whitespace-pre-wrap">{l.need}</p><p className="text-xs text-ink-3">Đồng ý liên hệ lúc {when(Date.parse(l.consentAt))}</p></div>
    <label className="grid gap-2 text-[13px]">Ghi chú sau cuộc gọi<textarea rows={4} className={moduleArea} value={note} onChange={e => setNote(e.target.value)} /></label>
    <div className="grid grid-cols-2 gap-2">{(['contacted', 'won', 'lost', 'new'] as const).map(s => <Btn key={s} kind={l.status === s ? 'primary' : undefined} disabled={busy} onClick={() => void onSave({ status: s, note })}>{label[s]}</Btn>)}</div>
  </div>
}
