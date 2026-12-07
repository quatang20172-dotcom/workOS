import ModuleSales from '../ModuleSales'
import { customersCsv, downloadCustomersCsv, matchesCustomer } from '../../lib/customers'
import { ResetPasswordButton } from '../../components/PasswordSecurity'
import { BrandKitPanel } from '../client/BrandKits'
import { useState, useEffect, useTransition } from 'react'
import { adjustManagedCredit, updateManagedCustomer } from '@/workos/actions/staff'
import { getModules, type SalesWorkspace } from '@/workos/actions/modules'
import { findPlan, findService } from '../../lib/catalog'
import { hashParam, navigate } from '../../router'
import { ClientHealthCard, HealthBadge, useClientHealth } from '../../components/ClientHealth'
import { needsCare } from '@/workos/lib/client-health'
import { QUOTE_STATUS_HINT, effectiveQuoteStatus, quoteStatusLabel } from '../../lib/quote-status'
import { canStaff, creditOf, orderStatusAdmin, useStore } from '../../store'
import { Btn, DataTable, DetailLayout, Empty, Icon, ListToolbar, Modal, Page, PageHead, day, vnd, when, type DataColumn } from '../../ui'

export default function Customers({ selected, tab }: { selected?: string; tab?: string }) {
  const { db } = useStore()
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [plan, setPlan] = useState('')
  const [sort, setSort] = useState('spend')
  const [care, setCare] = useState(() => hashParam('suc-khoe') === 'can-cham' ? 'can-cham' : '')
  const health = useClientHealth()
  const [modulesError, setModulesError] = useState('')
  const [modulesLoading, setModulesLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [workspaces, setWorkspaces] = useState<SalesWorkspace[]>([])

  const canManageSales = canStaff(db, 'sales.manage')
  useEffect(() => {
    if (!canManageSales) { setWorkspaces([]); setModulesLoading(false); return }
    let alive = true
    setModulesLoading(true)
    setModulesError('')
    getModules().then((res) => {
      if (alive && res?.sales) setWorkspaces(res.sales)
    }).catch(() => { if (alive) setModulesError('Không tải được Trợ lý bán hàng.') }).finally(() => { if (alive) setModulesLoading(false) })
    return () => { alive = false }
  }, [revision, canManageSales])

  const rows = db.customers.map((c) => {
    const orders = db.orders.filter((o) => o.customer === c.id)
    const spend = db.payments.filter((p) => p.customer === c.id && p.status === 'paid' && p.method === 'qr').reduce((s, p) => s + p.amount, 0)
    const lastAt = Math.max(c.createdAt, ...orders.map((o) => o.createdAt))
    return { c, orders, spend, lastAt }
  }).filter((r) => matchesCustomer(r.c, { search: q, tag, plan }) && (care !== 'can-cham' || (() => { const h = health.byId.get(r.c.id); return Boolean(h && needsCare(h)) })()))
    .sort((a, b) => sort === 'name' ? a.c.name.localeCompare(b.c.name, 'vi') : sort === 'recent' ? b.lastAt - a.lastAt : sort === 'health' ? (health.byId.get(a.c.id)?.score ?? 101) - (health.byId.get(b.c.id)?.score ?? 101) : b.spend - a.spend)
  const sel = db.customers.find((c) => c.id === selected)
  if (selected) return <Page max={1280}>{sel ? <CustomerPanel key={sel.id} id={sel.id} tab={tab} workspaces={workspaces} modulesLoading={modulesLoading} modulesError={modulesError} retryModules={() => setRevision(v => v + 1)} /> : <Empty text="Không tìm thấy khách hàng." cta={<Btn onClick={() => navigate('/admin/khach-hang')}>Về danh sách khách</Btn>} />}</Page>
  const tags = [...new Set(db.customers.flatMap(c => c.tags ?? []))].sort((a, b) => a.localeCompare(b, 'vi'))
  const plans = [...new Set(db.customers.flatMap(c => c.plan ? [c.plan.code] : []))]
  const filterClass = 'min-h-11 px-2.5 border border-line rounded-r text-[13px] bg-white min-w-0 max-sm:w-full'
  type Row = (typeof rows)[number]
  const customerColumns: DataColumn<Row>[] = [
    { key: 'name', header: 'Khách hàng', minWidth: 220, mobile: 'title', render: ({ c }) => <a href={`#/admin/khach-hang/${encodeURIComponent(c.id)}/thong-tin`} className="font-medium hover:underline underline-offset-4">{c.name || 'Khách mới'}</a>,
      secondary: ({ c }) => <span className="[overflow-wrap:anywhere]">{c.contact.trim() && c.contact.trim().toLocaleLowerCase('vi-VN') !== (c.businessName || c.name).trim().toLocaleLowerCase('vi-VN') ? `${c.contact} · ` : ''}{c.email}</span> },
    { key: 'industry', header: 'Ngành', minWidth: 120, mobile: 'hide', className: 'text-ink-2', render: ({ c }) => c.industry?.trim() || '—' },
    { key: 'plan', header: 'Gói', minWidth: 110, render: ({ c }) => c.plan ? (findPlan(c.plan.code)?.name ?? c.plan.code) : <span className="text-ink-3">—</span> },
    ...(health.allowed ? [{ key: 'health', header: 'Sức khỏe', minWidth: 150, render: ({ c }: Row) => health.loading ? <span className="text-xs text-ink-3">…</span> : <HealthBadge health={health.byId.get(c.id)} /> } satisfies DataColumn<Row>] : []),
    { key: 'orders', header: 'Đơn', align: 'end', minWidth: 64, className: 'tabular-nums', render: ({ orders }) => orders.length },
    { key: 'spend', header: 'Đã chi', align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: ({ spend }) => vnd(spend) },
    { key: 'credit', header: 'Số dư', align: 'end', nowrap: true, minWidth: 100, mobile: 'hide', className: 'tabular-nums', render: ({ c }) => vnd(Math.max(0, creditOf(db, c.id))) },
    { key: 'last', header: 'Hoạt động gần nhất', align: 'end', nowrap: true, minWidth: 130, className: 'tabular-nums text-xs text-ink-3', render: ({ lastAt }) => day(lastAt) },
  ]
  return (
    <Page max={1280}>
      <PageHead title="Khách hàng" sub={`${db.customers.length} khách · ${db.customers.filter((c) => c.plan).length} đang dùng gói tháng`} />
      <ListToolbar search={<input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Tìm tên, email, SĐT…" aria-label="Tìm khách hàng" className={`${filterClass} w-full`} />} filters={<div className="flex gap-2 flex-wrap max-sm:grid max-sm:grid-cols-2">
        <select aria-label="Lọc nhãn" className={filterClass} value={tag} onChange={e => setTag(e.target.value)}><option value="">Tất cả nhãn</option>{tags.map(t => <option key={t} value={t}>{t}</option>)}</select>
        <select aria-label="Lọc gói" className={filterClass} value={plan} onChange={e => setPlan(e.target.value)}><option value="">Tất cả gói</option><option value="none">Chưa dùng gói</option>{plans.map(code => <option key={code} value={code}>{findPlan(code)?.name ?? code}</option>)}</select>
        <select aria-label="Sắp xếp khách hàng" className={filterClass} value={sort} onChange={e => setSort(e.target.value)}><option value="spend">Đã chi nhiều nhất</option><option value="recent">Hoạt động gần nhất</option><option value="name">Tên A–Z</option>{health.allowed && <option value="health">Sức khỏe thấp nhất</option>}</select>
        {health.allowed && <select aria-label="Lọc sức khỏe" className={filterClass} value={care} onChange={e => setCare(e.target.value)}><option value="">Mọi mức sức khỏe</option><option value="can-cham">Cần chăm</option></select>}
      </div>} actions={<Btn aria-label="Xuất CSV" title="Xuất CSV" onClick={() => downloadCustomersCsv(customersCsv(rows.map(r => r.c), code => findPlan(code)?.name ?? code))}><Icon name="file" size={14} />Xuất CSV</Btn>} />
      {health.error && <div role="alert" className="text-sm text-warn-ink flex items-center gap-2 flex-wrap">{health.error}<Btn size="s" onClick={health.reload}>Thử lại</Btn></div>}
      {care === 'can-cham' && health.loading ? <p role="status" className="text-sm text-ink-3">Đang chấm điểm khách hàng…</p> : rows.length === 0 ? <Empty text={care === 'can-cham' ? 'Chưa có khách cần chăm.' : 'Không tìm thấy khách hàng.'} hint={care === 'can-cham' ? 'Khách chậm đặt lại, chậm thanh toán hoặc đánh giá thấp sẽ hiện ở đây.' : 'Thử đổi từ khóa hoặc bộ lọc khách hàng.'} /> : (
        <DataTable label="Khách hàng" rows={rows} rowKey={r => r.c.id} columns={customerColumns} />
      )}
    </Page>
  )
}

function CustomerPanel({ id, tab: requestedTab, workspaces, modulesLoading, modulesError, retryModules }: { id: string; tab?: string; workspaces: SalesWorkspace[]; modulesLoading: boolean; modulesError: string; retryModules: () => void }) {
  const { db, syncApp } = useStore()
  const c = db.customers.find((x) => x.id === id)!
  const orders = db.orders.filter((o) => o.customer === id)
  const ledger = db.ledger.filter((l) => l.customer === id)

  const salesWs = canStaff(db, 'sales.manage') ? workspaces.find((w) => w.customer === id) : undefined
  const tabs = [{ id: 'thong-tin', label: 'Thông tin' }, { id: 'don-bao-gia', label: 'Đơn & báo giá' }, { id: 'thuong-hieu', label: 'Thương hiệu' }, { id: 'credit', label: 'Credit' }, ...(salesWs ? [{ id: 'tro-ly-ban-hang', label: 'Trợ lý bán hàng' }] : [])]
  const tab = tabs.some(t => t.id === requestedTab) ? requestedTab : 'thong-tin'
  const quotes = db.quotes.filter(q => q.customer === id)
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
  const [confirmed, setConfirmed] = useState(false)
  const canAdjustCredit = canStaff(db, 'customers.credit')
  const close = () => navigate('/admin/khach-hang')

  const handleAddTag = () => {
    const val = newTag.trim()
    if (val && tags.length < 20 && !tags.includes(val)) {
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
    try {
      const res = await updateManagedCustomer(id, { tags, note })
      if (!res.ok) { setInfoError(res.error); return }
      setTags(res.customer.tags)
      setNote(res.customer.note)
      await syncApp()
      setInfoSuccess('Đã lưu thông tin.')
    } catch { setInfoError('Không thể cập nhật thông tin. Vui lòng tải lại trước khi thử lại.') }
  })

  return (
    <DetailLayout title={c.name || 'Khách mới'} back={close} status={<div className="flex gap-2 flex-wrap"><Btn kind="primary" onClick={() => navigate(`/admin/hop-thu/hoi-thoai/${encodeURIComponent(c.id)}`)}><Icon name="chat" size={14} /> Mở hội thoại</Btn>{canStaff(db, 'customers.read') && canStaff(db, 'settings.manage') && <ResetPasswordButton key={id} userId={id} />}</div>} tabs={<nav aria-label="Chi tiết khách" className="flex gap-2 flex-wrap">{tabs.map(t => <a key={t.id} href={`#/admin/khach-hang/${encodeURIComponent(id)}/${t.id}`} aria-current={tab === t.id ? 'page' : undefined} className={`min-h-11 px-3 inline-flex items-center rounded-r text-sm ${tab === t.id ? 'bg-hover font-medium' : 'hover:bg-soft'}`}>{t.label}</a>)}</nav>}>
      <div className="grid gap-5" aria-label={tabs.find(t => t.id === tab)?.label}>
        {tab === 'thuong-hieu' && <BrandKitPanel key={id} customer={id} staff readOnly />}
        {tab === 'tro-ly-ban-hang' && salesWs && <ModuleSales key={id} staff customer={id} />}
        {tab === 'thong-tin' && <div className="grid gap-5">
        <dl className="grid grid-cols-2 gap-px bg-line border border-line rounded-r2 overflow-hidden text-[13px] [&>div:last-child:nth-child(odd)]:col-span-2">
          {[['Người liên hệ', c.contact || '—'], ['Email', c.email || '—'], ['Điện thoại', c.phone || '—'], ['Kênh ưa thích', { zalo: 'Zalo', phone: 'Điện thoại', email: 'Email' }[c.channel]], ['MST', c.taxId || '—'], ['Gói', c.plan ? `${findPlan(c.plan.code)?.name ?? c.plan.code} · gia hạn ${day(c.plan.renewAt)}` : 'Không'], ['Credit', vnd(Math.max(0, creditOf(db, id)))]].map(([k, v]) => <div key={k} className="bg-white p-2.5 min-w-0"><dt className="text-xs text-ink-3">{k}</dt><dd className="truncate">{v}</dd></div>)}
        </dl>
        <ClientHealthCard customer={id} />
        <section className="grid gap-2 border border-line rounded-r2 p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Nhãn khách hàng</h3>
            <span className="text-xs text-ink-3">{tags.length} nhãn</span>
          </div>
          <div className="flex gap-1.5 flex-wrap items-center">
            {tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 text-xs border border-line bg-soft rounded-r px-2 h-7">
                {t}
                <button type="button" disabled={savingInfo} onClick={() => handleRemoveTag(t)} aria-label={`Xóa nhãn ${t}`} className="text-ink-3 hover:text-ink"><Icon name="x" size={10} /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-1.5 items-center mt-1">
            <input aria-label="Nhãn mới" disabled={savingInfo || tags.length >= 20} value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag() } }} placeholder="Thêm nhãn mới…" className="h-7 px-2 border border-line rounded-r text-xs flex-1 outline-none" />
            <Btn size="s" onClick={handleAddTag} disabled={savingInfo || tags.length >= 20 || !newTag.trim()}>+ Thêm</Btn>
          </div>
        </section>
        <section className="grid gap-2 border border-line rounded-r2 p-3">
          <h3 className="text-sm font-medium">Ghi chú nội bộ</h3>
          <textarea aria-label="Ghi chú nội bộ" maxLength={2000} disabled={savingInfo} value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Ghi chú dành cho đội ngũ vận hành…" className="border border-line rounded-r p-2 text-[13px] text-ink outline-none resize-none" />
          <div className="flex items-center justify-between">
            {infoError && <p role="alert" className="text-xs text-warn">{infoError}</p>}
            {infoSuccess && <p role="status" className="text-xs text-ok">{infoSuccess}</p>}
            <Btn kind="primary" size="s" className="ml-auto" disabled={savingInfo} onClick={handleSaveInfo}>{savingInfo ? 'Đang lưu…' : 'Lưu nhãn & ghi chú'}</Btn>
          </div>
        </section>
        {modulesLoading && <p role="status" className="text-sm">Đang tải Trợ lý bán hàng…</p>}
        {modulesError && <div role="alert" className="text-sm text-warn">{modulesError}<Btn onClick={retryModules}>Thử lại</Btn></div>}
        </div>}
        {tab === 'don-bao-gia' && <div className="grid gap-5">
        <section><h3 className="text-sm mb-2">Đơn hàng ({orders.length})</h3>
          <ul>{orders.map((o) => <li key={o.code} className="border-t border-line first:border-t-0"><a href={`#/admin/viec/${o.code}`} className="flex gap-3 py-2 text-[13px] hover:text-accent"><span className="font-mono text-xs text-ink-3 w-24">{o.code}</span><span className="flex-1 truncate">{findService(o.service)?.name ?? o.service}</span><span className="text-xs text-ink-3">{orderStatusAdmin(o)}</span><span className="tabular-nums w-24 text-right">{vnd(o.price.total)}</span></a></li>)}</ul>
          {orders.length === 0 && <p className="text-[13px] text-ink-3">Chưa có đơn.</p>}
        </section>
        <section><h3 className="text-sm mb-2">Báo giá ({quotes.length})</h3>
          {quotes.length === 0 ? <p className="text-sm text-ink-3">Chưa có báo giá.</p> : <ul>{quotes.map(q => <li key={q.code} className="border-t border-line first:border-t-0"><a href={`#/admin/bao-gia/${encodeURIComponent(q.code)}`} className="flex flex-wrap gap-x-3 gap-y-1 py-2 min-h-11 items-center text-[13px] hover:text-accent"><span className="font-mono text-xs w-24">{q.code}</span><span className="flex-1 min-w-[10rem] truncate">{q.packageSnapshot?.name ?? findService(q.service)?.name ?? q.service} · {q.brand}</span><span className="text-xs text-ink-3" title={QUOTE_STATUS_HINT[effectiveQuoteStatus(q)]}>{quoteStatusLabel(q)}{q.orderCode ? ` · đơn ${q.orderCode}` : ''}</span><span className="tabular-nums w-24 text-right">{vnd(q.price.total)}</span><span className="tabular-nums text-xs text-ink-3 w-28 text-right">cọc {vnd(q.price.depositAmount)}</span></a></li>)}</ul>}
        </section>
        </div>}
        {tab === 'credit' && <div className="grid gap-5">
        <div className="flex gap-3 flex-wrap items-center"><p className="text-sm">Số dư: {vnd(creditOf(db, id))}</p>{canAdjustCredit && <Btn onClick={() => { setConfirmed(false); setCreditError(''); setCredit(true) }}>Điều chỉnh credit</Btn>}</div>
        <section><h3 className="text-sm mb-2">Sổ credit</h3>
          {ledger.length === 0 ? <p className="text-[13px] text-ink-3">Chưa có giao dịch.</p> : <ul>{ledger.map((l) => <li key={l.id} className="flex gap-3 py-1.5 text-[13px] border-t border-line first:border-t-0"><span className="font-mono text-xs text-ink-3 w-28">{when(l.t)}</span><span className="flex-1">{l.text}</span><span className={`tabular-nums ${l.delta > 0 ? 'text-ok' : ''}`}>{l.delta > 0 ? '+' : '−'}{vnd(Math.abs(l.delta))}</span></li>)}</ul>}
        </section>
        </div>}
      </div>
      {credit && canAdjustCredit && (
        <div onClick={(e) => e.stopPropagation()}>
          <Modal title={`Điều chỉnh credit · ${c.name}`} onClose={() => { if (!savingCredit) setCredit(false) }}>
            <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Số tiền (âm để trừ)</span><input disabled={savingCredit} value={amt} onChange={(e) => { setAmt(e.target.value.replace(/[^\d-]/g, '')); setConfirmed(false) }} inputMode="numeric" className="h-9 px-2.5 border border-line rounded-r font-mono" /></label>
            <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Lý do (khách thấy trong sổ credit)</span><input disabled={savingCredit} maxLength={300} value={why} onChange={(e) => { setWhy(e.target.value); setConfirmed(false) }} className="h-9 px-2.5 border border-line rounded-r" /></label>
            <p className="text-sm">{Number(amt) < 0 ? 'Trừ' : 'Cộng'} {vnd(Math.abs(Number(amt) || 0))} cho {c.name}. Lý do: {why || '—'}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={savingCredit} />Tôi xác nhận khách hàng, số tiền và lý do điều chỉnh.</label>
            {creditError && <p role="alert" className="text-xs text-warn">{creditError}</p>}
            <div className="flex gap-2 justify-end"><Btn onClick={() => setCredit(false)} disabled={savingCredit}>Hủy</Btn><Btn kind="primary" disabled={!confirmed || !Number.isSafeInteger(Number(amt)) || !Number(amt) || Math.abs(Number(amt)) > 100_000_000 || why.trim().length < 3 || why.trim().length > 300 || savingCredit} onClick={() => startSavingCredit(async () => {
              setCreditError('')
              if (!canAdjustCredit || !confirmed) return
              try {
                const result = await adjustManagedCredit(id, Number(amt), why)
                if (!result.ok) { setCreditError(result.error); return }
                await syncApp()
                setCredit(false)
              } catch { setCreditError('Chưa xác minh được kết quả. Hãy đóng hộp thoại và tải lại sổ trước khi thử lại.'); setConfirmed(false) }
            })}>{savingCredit ? 'Đang lưu…' : 'Ghi nhận'}</Btn></div>
          </Modal>
        </div>
      )}
    </DetailLayout>
  )
}
