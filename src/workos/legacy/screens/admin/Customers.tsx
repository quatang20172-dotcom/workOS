import { ResetPasswordButton } from '../../components/PasswordSecurity'
import { BrandKitPanel } from '../client/BrandKits'
import { useState, useEffect, useTransition } from 'react'
import { adjustManagedCredit, updateManagedCustomer } from '@/workos/actions/staff'
import { getModules, type SalesWorkspace } from '@/workos/actions/modules'
import { findPlan, findService } from '../../lib/catalog'
import { navigate } from '../../router'
import { canStaff, creditOf, orderStatusAdmin, useStore } from '../../store'
import { Btn, Empty, Icon, Modal, Page, PageHead, day, vnd, when } from '../../ui'

export default function Customers({ selected }: { selected?: string }) {
  const { db } = useStore()
  const [q, setQ] = useState('')
  const [workspaces, setWorkspaces] = useState<SalesWorkspace[]>([])

  useEffect(() => {
    let alive = true
    getModules().then((res) => {
      if (alive && res?.sales) setWorkspaces(res.sales)
    }).catch(() => undefined)
    return () => { alive = false }
  }, [])

  const rows = db.customers.map((c) => {
    const orders = db.orders.filter((o) => o.customer === c.id)
    const spend = db.payments.filter((p) => p.customer === c.id && p.status === 'paid' && p.method === 'qr').reduce((s, p) => s + p.amount, 0)
    const lastAt = Math.max(c.createdAt, ...orders.map((o) => o.createdAt))
    return { c, orders, spend, lastAt }
  }).filter((r) => !q || (r.c.name + r.c.contact + r.c.email).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.spend - a.spend)
  const sel = db.customers.find((c) => c.id === selected)
  return (
    <Page max={1280}>
      <PageHead title="Khách hàng" sub={`${db.customers.length} khách · ${db.customers.filter((c) => c.plan).length} đang dùng gói tháng`} />
      <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Tìm tên, người liên hệ, email…" aria-label="Tìm khách hàng" className="h-8 max-md:h-11 px-2.5 border border-line rounded-r text-[13px] outline-none w-72 max-sm:w-full" />
      {rows.length === 0 ? <Empty text="Không tìm thấy khách hàng." hint="Thử đổi từ khóa hoặc bộ lọc khách hàng." /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[760px]">
            <thead><tr className="text-left text-xs text-ink-3 border-b border-line [&>th]:font-normal [&>th]:py-2 [&>th]:pr-3"><th>Khách hàng</th><th>Ngành</th><th>Gói</th><th className="text-right">Đơn</th><th className="text-right">Đã chi</th><th className="text-right">Credit</th><th className="text-right">Hoạt động gần nhất</th></tr></thead>
            <tbody>{rows.map(({ c, orders, spend, lastAt }) => (
              <tr key={c.id} onClick={() => navigate(`/admin/khach-hang/${c.id}`)} className="border-b border-line hover:bg-side cursor-pointer [&>td]:py-2.5 [&>td]:pr-3">
                <td><span className="block font-medium">{c.name || 'Khách mới'}</span><span className="block text-xs text-ink-3">{c.contact} · {c.email}</span></td>
                <td className="text-ink-2">{c.industry}</td>
                <td>{c.plan ? findPlan(c.plan.code)?.name : <span className="text-ink-3">—</span>}</td>
                <td className="text-right tabular-nums">{orders.length}</td>
                <td className="text-right tabular-nums">{vnd(spend)}</td>
                <td className="text-right tabular-nums">{vnd(Math.max(0, creditOf(db, c.id)))}</td>
                <td className="text-right font-mono text-xs text-ink-3">{day(lastAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {sel && <CustomerPanel id={sel.id} workspaces={workspaces} />}
    </Page>
  )
}

function CustomerPanel({ id, workspaces }: { id: string; workspaces: SalesWorkspace[] }) {
  const { db, adjustCredit, syncApp } = useStore()
  const c = db.customers.find((x) => x.id === id)!
  const orders = db.orders.filter((o) => o.customer === id)
  const ledger = db.ledger.filter((l) => l.customer === id)

  const [tab, setTab] = useState<'info' | 'brand'>('info')
  const [tags, setTags] = useState<string[]>(c.tags ?? [])
  const [newTag, setNewTag] = useState('')
  const [note, setNote] = useState<string>(c.note ?? '')
  const [savingInfo, startSavingInfo] = useTransition()
  const [infoError, setInfoError] = useState('')
  const [infoSuccess, setInfoSuccess] = useState('')

  const [credit, setCredit] = useState(false)
  const [amt, setAmt] = useState('100000')
  const [why, setWhy] = useState('Tặng khách quen')
  const [savingCredit, startSavingCredit] = useTransition()
  const [creditError, setCreditError] = useState('')
  const close = () => navigate('/admin/khach-hang')

  const handleAddTag = () => {
    const val = newTag.trim()
    if (val && !tags.includes(val)) {
      setTags([...tags, val])
      setNewTag('')
    }
  }

  const handleRemoveTag = (t: string) => {
    setTags(tags.filter((item) => item !== t))
  }

  const handleSaveInfo = () => startSavingInfo(async () => {
    setInfoError('')
    setInfoSuccess('')
    const res = await updateManagedCustomer(id, { tags, note })
    if (!res.ok) {
      setInfoError(res.error)
      return
    }
    await syncApp()
    setInfoSuccess('Đã lưu thông tin.')
    setTimeout(() => setInfoSuccess(''), 2500)
  })

  const salesWs = workspaces.find((w) => w.customer === id)

  return (
    <div className="fixed inset-0 z-[80] bg-ink/30" onClick={close}>
      <aside onClick={(e) => e.stopPropagation()} className="enter absolute right-0 top-0 h-full w-[480px] max-w-full bg-white border-l border-line overflow-auto p-5 grid gap-5 content-start" aria-label={c.name}>
        <div className="flex items-start gap-2">
          <div><h2 className="text-base">{c.name || 'Khách mới'}</h2><p className="text-[13px] text-ink-3">{c.contact} · khách từ {day(c.createdAt)}</p></div>
          <button type="button" onClick={close} aria-label="Đóng" className="ml-auto size-10 grid place-items-center rounded-r hover:bg-soft text-ink-3"><Icon name="x" /></button>
        </div>
        <div className="flex gap-2 flex-wrap"><Btn kind="primary" onClick={() => navigate(`/admin/hop-thu/${c.id}`)}><Icon name="chat" size={14} /> Mở hội thoại</Btn>{canStaff(db, 'customers.credit') && <Btn onClick={() => setCredit(true)}>Điều chỉnh credit</Btn>}</div>
        {canStaff(db, 'customers.read') && canStaff(db, 'settings.manage') && <ResetPasswordButton key={id} userId={id} />}
        <div role="tablist" aria-label="Chi tiết khách"><Btn role="tab" aria-selected={tab === 'info'} onClick={() => setTab('info')}>Thông tin</Btn><Btn role="tab" aria-selected={tab === 'brand'} onClick={() => setTab('brand')}>Thương hiệu</Btn></div>
        {tab === 'brand' && <BrandKitPanel key={id} customer={id} staff readOnly={!canStaff(db, 'work.manage')} />}
        {tab === 'info' && <div className="grid gap-5">
        <dl className="grid grid-cols-2 gap-px bg-line border border-line rounded-r2 overflow-hidden text-[13px]">
          {[['Email', c.email || '—'], ['Điện thoại', c.phone || '—'], ['Kênh ưa thích', { zalo: 'Zalo', phone: 'Điện thoại', email: 'Email' }[c.channel]], ['MST', c.taxId || '—'], ['Gói', c.plan ? `${findPlan(c.plan.code)?.name} · gia hạn ${day(c.plan.renewAt)}` : 'Không'], ['Credit', vnd(Math.max(0, creditOf(db, id)))]].map(([k, v]) => <div key={k} className="bg-white p-2.5 min-w-0"><dt className="text-xs text-ink-3">{k}</dt><dd className="truncate">{v}</dd></div>)}
        </dl>
        <section className="grid gap-2 border border-line rounded-r2 p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Nhãn khách hàng</h3>
            <span className="text-xs text-ink-3">{tags.length} nhãn</span>
          </div>
          <div className="flex gap-1.5 flex-wrap items-center">
            {tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 text-xs border border-line bg-soft rounded-r px-2 h-7">
                {t}
                <button type="button" onClick={() => handleRemoveTag(t)} aria-label={`Xóa nhãn ${t}`} className="text-ink-3 hover:text-ink"><Icon name="x" size={10} /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-1.5 items-center mt-1">
            <input value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag() } }} placeholder="Thêm nhãn mới…" className="h-7 px-2 border border-line rounded-r text-xs flex-1 outline-none" />
            <Btn size="s" onClick={handleAddTag} disabled={!newTag.trim()}>+ Thêm</Btn>
          </div>
        </section>
        <section className="grid gap-2 border border-line rounded-r2 p-3">
          <h3 className="text-sm font-medium">Ghi chú nội bộ</h3>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Ghi chú dành cho đội ngũ vận hành…" className="border border-line rounded-r p-2 text-[13px] text-ink outline-none resize-none" />
          <div className="flex items-center justify-between">
            {infoError && <p role="alert" className="text-xs text-warn">{infoError}</p>}
            {infoSuccess && <p className="text-xs text-ok">{infoSuccess}</p>}
            <Btn kind="primary" size="s" className="ml-auto" disabled={savingInfo} onClick={handleSaveInfo}>{savingInfo ? 'Đang lưu…' : 'Lưu nhãn & ghi chú'}</Btn>
          </div>
        </section>
        <section><h3 className="text-sm mb-2">Đơn hàng ({orders.length})</h3>
          <ul>{orders.map((o) => <li key={o.code} className="border-t border-line first:border-t-0"><a href={`#/admin/viec/${o.code}`} className="flex gap-3 py-2 text-[13px] hover:text-accent"><span className="font-mono text-xs text-ink-3 w-24">{o.code}</span><span className="flex-1 truncate">{findService(o.service)!.name}</span><span className="text-xs text-ink-3">{orderStatusAdmin(o)}</span><span className="tabular-nums w-24 text-right">{vnd(o.price.total)}</span></a></li>)}</ul>
          {orders.length === 0 && <p className="text-[13px] text-ink-3">Chưa có đơn.</p>}
        </section>
        {(() => {
          const sa = salesWs ?? db.sales.find((x) => x.customer === id)
          return (
            <section><h3 className="text-sm mb-2">Agent bán hàng</h3>
              {sa ? <a href={`#/admin/agent-khach/${id}`} className="block border border-line rounded-r2 p-3 text-[13px] hover:bg-soft">
                {'name' in sa ? sa.name : 'Shop'} · {sa.status === 'live' ? 'Đang chạy' : sa.status === 'paused' ? 'Tạm dừng' : 'Đang thiết lập'} · {('conv' in sa ? sa.conv : (sa.leads?.length ?? 0)).toLocaleString('vi-VN')} tương tác · {sa.leads.length} lead
                {'help' in sa && (sa.help ?? []).some((h) => h.status === 'open') && <span className="block text-xs text-accent">Khách đang nhờ hỗ trợ</span>}
              </a> : <p className="text-[13px] text-ink-3">Chưa đăng ký.</p>}
            </section>
          )
        })()}
        <section><h3 className="text-sm mb-2">Sổ credit</h3>
          {ledger.length === 0 ? <p className="text-[13px] text-ink-3">Chưa có giao dịch.</p> : <ul>{ledger.map((l) => <li key={l.id} className="flex gap-3 py-1.5 text-[13px] border-t border-line first:border-t-0"><span className="font-mono text-xs text-ink-3 w-28">{when(l.t)}</span><span className="flex-1">{l.text}</span><span className={`tabular-nums ${l.delta > 0 ? 'text-ok' : ''}`}>{l.delta > 0 ? '+' : '−'}{vnd(Math.abs(l.delta))}</span></li>)}</ul>}
        </section>
        </div>}
      </aside>
      {credit && (
        <div onClick={(e) => e.stopPropagation()}>
          <Modal title={`Điều chỉnh credit · ${c.name}`} onClose={() => setCredit(false)}>
            <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Số tiền (âm để trừ)</span><input value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d-]/g, ''))} inputMode="numeric" className="h-9 px-2.5 border border-line rounded-r font-mono" /></label>
            <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Lý do (khách thấy trong sổ credit)</span><input value={why} onChange={(e) => setWhy(e.target.value)} className="h-9 px-2.5 border border-line rounded-r" /></label>
            {creditError && <p role="alert" className="text-xs text-warn">{creditError}</p>}
            <div className="flex gap-2 justify-end"><Btn onClick={() => setCredit(false)} disabled={savingCredit}>Hủy</Btn><Btn kind="primary" disabled={!Number(amt) || !why.trim() || savingCredit} onClick={() => startSavingCredit(async () => {
              setCreditError('')
              const result = await adjustManagedCredit(id, Number(amt), why)
              if (!result.ok) { setCreditError(result.error); return }
              adjustCredit(id, Number(amt), why.trim())
              setCredit(false)
            })}>{savingCredit ? 'Đang lưu…' : 'Ghi nhận'}</Btn></div>
          </Modal>
        </div>
      )}
    </div>
  )
}
