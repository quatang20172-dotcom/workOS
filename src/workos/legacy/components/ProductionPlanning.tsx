import { useEffect, useState } from 'react'
import { assignProductionOrder, getProductionPlanning, saveProductionSettings } from '@/workos/actions/productionPlanning'
import { type ProductionPlanning, type ProductionOrder, type ProductionSettings, type WorkSize } from '@/workos/lib/production-planning'
import { Btn, StatusBadge, useLoadTimeout } from '../ui'
import { hoursLabel, slaRiskBadge } from '../lib/work-card'

export function useProductionPlanning(code?: string, disabled = false) {
  const [data, setData] = useState<ProductionPlanning | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let alive = true
    let pending = false
    setData(null)
    if (disabled) return
    const load = async () => {
      if (pending) return
      pending = true
      try {
        const result = await getProductionPlanning(code)
        if (alive) { setData(result); setError('') }
      } catch { if (alive) setError('Không tải được tải việc và SLA.') }
      finally { pending = false }
    }
    void load()
    const timer = window.setInterval(() => { void load() }, 30000)
    window.addEventListener('focus', load)
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', load) }
  }, [code, revision, disabled])
  const timedOut = useLoadTimeout(!disabled && !data && !error, undefined, revision)
  return { data, error: error || (timedOut ? 'Không tải được tải việc và SLA: máy chủ phản hồi quá lâu.' : ''), refresh: () => setRevision(v => v + 1) }
}
type PlanningState = ReturnType<typeof useProductionPlanning>
export function SlaBadge({ order }: { order?: ProductionOrder }) {
  const badge = slaRiskBadge(order?.risk)
  if (!badge) return null
  return <span title="Ước lượng theo bước và giờ làm việc; “Nguy cơ trễ” gồm cả việc không còn đủ giờ để hoàn thành."><StatusBadge tone={badge.tone}>{badge.label}</StatusBadge></span>
}
export function WorkloadPanel({ state, collapsible = false }: { state: PlanningState; collapsible?: boolean }) {
  const { data, error, refresh } = state
  if (collapsible) {
    const over = data?.staff.filter(s => s.points > s.capacity).length ?? 0
    return <details aria-label="Tải việc" className="group border border-line rounded-r2 bg-white">
      <summary className="flex items-center gap-2 min-h-11 px-4 cursor-pointer list-none text-ui">
        <span aria-hidden="true" className="text-ink-3 transition-transform group-open:rotate-90">›</span><h2 className="text-ui font-medium">Tải việc chuyên viên</h2>
        <span className="text-xs text-ink-3">{data ? `${data.staff.length} người${over ? ` · ${over} quá tải` : ''}` : error ? 'Lỗi tải' : 'Đang tải…'}</span>
        {over > 0 && <StatusBadge tone="warn" className="ml-auto">Quá tải</StatusBadge>}
      </summary>
      <div className="px-4 pb-4"><WorkloadPanel state={state} /></div>
    </details>
  }
  return <section aria-label="Tải việc" className="grid gap-3 border border-line rounded-r2 p-4">
    <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-medium">Tải việc</h2><Btn onClick={refresh}>Làm mới tải việc</Btn></div>
    {error && <p role="alert">{error} <Btn onClick={refresh}>Thử lại</Btn></p>}
    {!data && !error && <p role="status">Đang tải dữ liệu tải việc…</p>}
    {data && <>
      <p className="text-xs text-ink-3">S=1, M=2, L=3 điểm. SLA ước lượng theo stage; “Trễ” gồm việc không còn đủ giờ làm việc để hoàn thành.</p>
      {!data.staff.length ? <p>Chưa có chuyên viên hoạt động.</p> : <div className="overflow-x-auto"><table className="w-full text-sm text-left">
        <thead><tr>{['Chuyên viên', 'Số việc', 'Điểm / sức chứa', 'Sát hạn', 'Trễ'].map(h => <th key={h} scope="col" className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{data.staff.map(s => <tr key={s.id} className="border-t border-line"><td className="p-2">{s.name}</td><td>{s.count}</td><td className={s.points > s.capacity ? 'text-warn' : ''}>{s.points} / {s.capacity}{s.points > s.capacity ? ' · Quá tải' : ''}</td><td>{s.tight}</td><td>{s.late}</td></tr>)}</tbody>
      </table></div>}
    </>}
  </section>
}
export function ProductionSummary() {
  const state = useProductionPlanning()
  const { data, error, refresh } = state
  return <section aria-label="Rủi ro SLA" className="border border-line rounded-r2 p-4 grid gap-2">
    <h2 className="text-sm font-medium">Rủi ro SLA</h2>
    {error && <p role="alert">{error} <Btn onClick={refresh}>Thử lại tải SLA</Btn></p>}
    {!data && !error && <p role="status">Đang tải SLA…</p>}
    {data && <><p className="text-sm">Ổn: {data.orders.filter(o => o.risk === 'ok').length} · Sát hạn: {data.orders.filter(o => o.risk === 'tight').length} · Trễ: {data.orders.filter(o => o.risk === 'late').length}</p>
      <p className="text-xs text-ink-3">Ước lượng theo stage và giờ làm việc. Trễ gồm cả việc chưa quá hạn nhưng không đủ giờ để hoàn thành.</p>
      <ul>{data.orders.filter(o => o.risk === 'late' || o.risk === 'tight').map(o => <li key={o.code}><a className="inline-flex gap-2 py-2 text-sm" href={`#/admin/viec/${encodeURIComponent(o.code)}`}>{o.code}<SlaBadge order={o} /></a></li>)}</ul>
      {!data.orders.length && <p>Chưa có việc.</p>}
    </>}
  </section>
}
export function ProductionAssignment({ code, onSaved }: { code: string; onSaved: () => Promise<unknown> }) {
  const { data, error, refresh } = useProductionPlanning(code)
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const order = data?.orders.find(o => o.code === code)
  return <section id="job-assign" aria-label="SLA và phân công" className="scroll-mt-40 border border-line rounded-r p-3 grid gap-2 text-sm">
    <h3>SLA và phân công chuyên viên</h3>
    {error && <p role="alert">{error} <Btn onClick={refresh}>Thử lại</Btn></p>}
    {!data && !error && <p role="status">Đang tải dữ liệu tải việc…</p>}
    {order && <><SlaBadge order={order} /><p>Ước lượng cần {hoursLabel(order.remainingHours)} · còn {order.availableHours === null ? 'chưa rõ giờ' : hoursLabel(order.availableHours)} làm việc trước hạn.</p>
      {order.unassignedSince && <p className="text-warn">Chưa phân công sau hơn 4 giờ nhận cọc.</p>}</>}
    {data?.canAssign && data.suggestions.length > 0 && <>
      <label className="grid gap-1">Người phụ trách — gợi ý theo kỹ năng và tải thấp
        <select aria-label="Gợi ý người phụ trách" value={selected} disabled={busy} onChange={e => { setSelected(e.target.value); setMessage('') }} className="border border-line rounded-r p-2">
          <option value="">Chọn chuyên viên</option>
          {data.suggestions.map(s => <option key={s.id} value={s.id}>{s.name}{s.id === order?.reviewer ? ' (hiện tại)' : ''} · {s.reason}</option>)}
        </select>
      </label>
      <Btn disabled={busy || !data.suggestions.some(s => s.id === selected)} onClick={async () => {
        setBusy(true); setMessage(''); setSaveError('')
        try { await assignProductionOrder(code, selected); refresh(); await onSaved(); setMessage('Đã phân công chuyên viên.') }
        catch (e) { setSaveError(e instanceof Error ? e.message : 'Không phân công được.') }
        finally { setBusy(false) }
      }}>{busy ? 'Đang phân công…' : 'Phân công'}</Btn>
    </>}
    {data?.canAssign && order && order.risk !== 'closed' && !data.suggestions.length && <p>Chưa có chuyên viên hoạt động để phân công.</p>}
    {message && <p role="status">{message}</p>}{saveError && <p role="alert">{saveError}</p>}
  </section>
}
export function ProductionSettingsPanel() {
  const { data, error, refresh } = useProductionPlanning()
  const [draft, setDraft] = useState<ProductionSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const f = draft ?? data?.settings
  const update = (change: Partial<ProductionSettings>) => { if (f) setDraft({ ...f, ...change }); setMessage('') }
  return <section aria-label="Cài đặt tải việc" className="border border-line rounded-r2 p-4 grid gap-3 text-sm">
    <h2>Sức chứa và giờ làm việc sản xuất</h2>
    {error && <p role="alert">{error} <Btn onClick={refresh}>Thử lại</Btn></p>}
    {!f && !error && <p role="status">Đang tải cài đặt tải việc…</p>}
    {f && data?.canConfigure && <fieldset disabled={busy} className="grid gap-3">
      <p className="text-xs text-ink-3">Giờ Việt Nam, ca trong ngày; dùng riêng cho ước lượng SLA. Lưu bằng nút bên dưới.</p>
      <label>Sức chứa mặc định (điểm) <input aria-label="Sức chứa mặc định" type="number" min={1} max={100} value={f.defaultCapacity} onChange={e => update({ defaultCapacity: Number(e.target.value) })} /></label>
      <div className="flex flex-wrap gap-3">{(['startHour', 'endHour'] as const).map((key, i) => <label key={key}>{i === 0 ? 'Giờ bắt đầu' : 'Giờ kết thúc'} <input aria-label={i === 0 ? 'Giờ bắt đầu sản xuất' : 'Giờ kết thúc sản xuất'} type="number" min={i === 0 ? 0 : 1} max={i === 0 ? 23 : 24} value={f[key]} onChange={e => update({ [key]: Number(e.target.value) })} /></label>)}</div>
      <div role="group" aria-label="Ngày làm việc" className="flex flex-wrap gap-3">{['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'].map((day, i) => <label key={day}><input type="checkbox" checked={f.workDays.includes(i)} onChange={e => update({ workDays: e.target.checked ? [...f.workDays, i] : f.workDays.filter(d => d !== i) })} /> {day}</label>)}</div>
      {data.staff.map(s => <label key={s.id}>{s.name} — sức chứa <input aria-label={`Sức chứa ${s.name}`} type="number" min={1} max={100} value={f.capacities[s.id] ?? f.defaultCapacity} onChange={e => update({ capacities: { ...f.capacities, [s.id]: Number(e.target.value) } })} /><Btn onClick={() => { const capacities = { ...f.capacities }; delete capacities[s.id]; update({ capacities }) }}>Dùng mặc định</Btn></label>)}
      {data.services.map(s => <label key={s.code}>{s.name} — cỡ việc <select aria-label={`Cỡ việc ${s.name}`} value={f.serviceSizes[s.code] ?? ''} onChange={e => { const serviceSizes = { ...f.serviceSizes }; if (e.target.value) serviceSizes[s.code] = e.target.value as WorkSize; else delete serviceSizes[s.code]; update({ serviceSizes }) }}>
        <option value="">Mặc định theo dịch vụ</option><option value="S">S · 1 điểm</option><option value="M">M · 2 điểm</option><option value="L">L · 3 điểm</option>
      </select></label>)}
      <Btn disabled={busy || !draft} onClick={async () => {
        setBusy(true); setMessage(''); setSaveError('')
        try { await saveProductionSettings(f); setDraft(null); refresh(); setMessage('Đã lưu cấu hình tải việc.') }
        catch (e) { setSaveError(e instanceof Error ? e.message : 'Không lưu được cấu hình.') }
        finally { setBusy(false) }
      }}>{busy ? 'Đang lưu…' : 'Lưu cấu hình tải việc'}</Btn>
    </fieldset>}
    {message && <p role="status">{message}</p>}{saveError && <p role="alert">{saveError}</p>}
  </section>
}
