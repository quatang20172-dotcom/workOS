import { readVideoDuration } from '../lib/video-metadata'
import { useEffect, useState } from 'react'
import { assignOrderReviewer, getOrderAssetUrl, listOrderAssets, submitOrderDraft, uploadOrderAsset } from '@/workos/actions/delivery'
import type { OrderAsset } from '@/workos/lib/order-delivery'
import { useStore, type Order } from '../store'
import { Btn, Empty, FileInput, Icon } from '../ui'

export function OrderFileList({ o, kind, version }: { o: Order; kind: 'preview' | 'original'; version?: number }) {
  const { db } = useStore()
  const [files, setFiles] = useState<OrderAsset[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  useEffect(() => { let alive = true; void listOrderAssets(o.code).then(r => { if (alive) setFiles(r) }).catch(e => { if (alive) setError(e.message) }); return () => { alive = false } }, [o.code, o.version, o.job])
  const selected = files.filter(f => f.kind === kind && (version === undefined || f.version === version))
  return <section className="grid gap-3">{error && <p role="alert" className="text-xs text-warn">{error}</p>}
    {!selected.length ? <Empty text={kind === 'preview' ? 'Chưa có bản nháp được gửi duyệt.' : 'Studio chưa tải tệp bàn giao.'} cta={<a className="inline-flex items-center min-h-11 text-accent" href={db.session.admin ? "#/admin/viec" : "#/app/chat"}>{db.session.admin ? "Mở Sản xuất" : "Mở Trợ lý"}</a>} /> : <ul className="divide-y divide-line border-y border-line">{selected.map(f => <li key={f.id} className="flex items-center gap-3 py-3"><Icon name="file" /><span className="flex-1 min-w-0"><span className="block text-sm break-words">{f.label}</span><span className="text-xs text-ink-3">v{f.version} · {(f.filesize / 1024).toFixed(0)} KB · {f.filename}</span></span><Btn size="s" disabled={Boolean(busy)} onClick={async () => { setBusy(f.id); setError(''); try { const result = await getOrderAssetUrl({ code: o.code, asset: f.id }); window.open(result.url, '_blank', 'noopener,noreferrer') } catch (e) { setError(e instanceof Error ? e.message : 'Không mở được tệp.') } finally { setBusy('') } }}><Icon name={kind === 'preview' ? 'eye' : 'down'} />{kind === 'preview' ? 'Xem bản nháp' : 'Tải về'}</Btn></li>)}</ul>}
  </section>
}

export default function OrderDelivery({ o }: { o: Order }) {
  const { db, syncApp } = useStore()
  const [kind, setKind] = useState<'preview' | 'original'>('preview')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  async function perform(action: () => Promise<unknown>, message: string) { setBusy(true); setError(''); setNotice(''); try { await action(); await syncApp(); setRefresh(n => n + 1); setNotice(message) } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.') } finally { setBusy(false) } }
  return <section className="grid gap-3 border-y border-line py-4"><h3 className="text-sm">Bản nháp & bàn giao</h3>
    <label className="grid gap-1 text-[13px]">Người duyệt<select className="h-10 border border-line rounded-r bg-background px-2" value={o.reviewer ?? ''} disabled={busy} onChange={e => { if (e.target.value) void perform(() => assignOrderReviewer({ code: o.code, reviewer: e.target.value }), 'Đã phân công người duyệt.') }}><option value="">Chưa phân công</option>{db.staff.filter(s => s.active && ['admin', 'specialist', 'manager'].includes(s.role)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <div className="flex gap-2" role="group" aria-label="Loại tệp">{(['preview', 'original'] as const).map(k => <Btn key={k} size="s" kind={kind === k ? 'primary' : 'plain'} onClick={() => setKind(k)}>{k === 'preview' ? 'Bản nháp' : 'Tệp gốc'}</Btn>)}</div>
    <label className="grid gap-1 text-[13px]">Tên tệp bàn giao<input className="h-10 border border-line rounded-r bg-background px-2" value={label} onChange={e => setLabel(e.target.value)} /></label>
    <label className="grid gap-1 text-[13px]">Tải tệp (tối đa 10 MB)<FileInput aria-label="Tải tệp đơn hàng" accept=".png,.jpg,.jpeg,.webp,.pdf,.mp4,.zip,.txt" disabled={busy || label.trim().length < 2} onChange={async e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 10_000_000) { setError('Tệp phải nhỏ hơn 10 MB.'); return } const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file) }); const durationSec = await readVideoDuration(file); await perform(() => uploadOrderAsset({ code: o.code, kind, label, durationSec, upload: { name: file.name, type: file.type, dataUrl } }), 'Đã tải tệp.'); e.target.value = '' }} /></label>
    {o.status === 'active' && ['queued', 'assigned', 'running', 'revision_requested'].includes(o.job) && <Btn kind="primary" disabled={busy} onClick={() => void perform(() => submitOrderDraft(o.code), 'Đã gửi bản nháp chờ chuyên viên duyệt.')}><Icon name="eye" />Gửi bản nháp chờ duyệt</Btn>}
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}{notice && <p role="status" className="text-xs text-ok">{notice}</p>}
    <OrderFileList key={`${refresh}-preview`} o={o} kind="preview" /><OrderFileList key={`${refresh}-original`} o={o} kind="original" />
  </section>
}