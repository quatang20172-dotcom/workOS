import { useState } from 'react'
import { createManagedService } from '@/workos/actions/staff'
import { CATALOG, hydrateCatalog } from '../lib/catalog'
import { useStore } from '../store'
import { Btn, Modal } from '../ui'
import { moduleArea, moduleField } from './ModuleWorkspace'

export default function CreateService({ onClose }: { onClose: () => void }) {
  const { savePrice, syncApp } = useStore()
  const [form, setForm] = useState({ code: '', name: '', shortName: '', description: '', basePrice: 100000, rushSurcharge: 0, includedRevisions: 2, slaDays: 3, active: true })
  const [deliverables, setDeliverables] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const result = await createManagedService({ ...form, deliverables: deliverables.split('\n').map(label => ({ label: label.trim() })).filter(item => item.label), options: [] })
      if (!result.ok) { setError(result.error); return }
      const previous = CATALOG.map(s => ({ ...s, shortName: s.short, description: s.desc, deliverables: s.deliverables.map(label => ({ label })) }))
      hydrateCatalog([...previous, result.service])
      savePrice({ ...form, deliverables: result.service.deliverables, options: [] })
      await syncApp()
      onClose()
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được dịch vụ.') }
    finally { setBusy(false) }
  }
  return <Modal wide title="Thêm dịch vụ" onClose={() => { if (!busy) onClose() }}>
    <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit() }}>
      <label className="grid gap-2 text-[13px]">Tên dịch vụ<input required className={moduleField} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
        <label className="grid gap-2 text-[13px]">Mã dịch vụ<input required pattern="[a-z0-9][a-z0-9-]{1,59}" placeholder="vd: seo-bai-viet" className={moduleField} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></label>
        <label className="grid gap-2 text-[13px]">Tên ngắn<input required className={moduleField} value={form.shortName} onChange={e => setForm({ ...form, shortName: e.target.value })} /></label>
      </div>
      <label className="grid gap-2 text-[13px]">Mô tả<textarea required rows={3} className={moduleArea} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">{([['basePrice', 'Giá gốc (đ)', 100000, 100000000], ['rushSurcharge', 'Phụ phí giao gấp (đ)', 0, 100000000], ['includedRevisions', 'Lượt sửa miễn phí', 0, 10], ['slaDays', 'Hạn giao (ngày)', 1, 365]] as const).map(([key, label, min, max]) => <label key={key} className="grid gap-2 text-[13px]">{label}<input required type="number" min={min} max={max} className={moduleField} value={form[key]} onChange={e => setForm({ ...form, [key]: Number(e.target.value) })} /></label>)}</div>
      <label className="grid gap-2 text-[13px]">Sản phẩm bàn giao<textarea required rows={3} className={moduleArea} placeholder="Mỗi sản phẩm một dòng" value={deliverables} onChange={e => setDeliverables(e.target.value)} /></label>
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />Đang bán</label>
      {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
      <div className="flex gap-2"><Btn type="submit" kind="primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Tạo dịch vụ'}</Btn><Btn disabled={busy} onClick={onClose}>Hủy</Btn></div>
    </form>
  </Modal>
}