import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { readVideoDuration } from '../lib/video-metadata'
import { useEffect, useRef, useState } from 'react'
import { assignOrderReviewer, discardAgentDraftAsset, getOrderAssetUrl, listOrderAssets, submitOrderDraft, uploadOrderAsset, promoteAgentDraftAsset } from '@/workos/actions/delivery'
import { listReviewAgents, sendReviewToAgent } from '@/workos/actions/review'
import type { OrderAsset } from '@/workos/lib/order-delivery'
import { canStaff, useStore, type Order } from '../store'
import { Btn, Empty, FileInput, Icon } from '../ui'

export function OrderFileList({ o, kind, version }: { o: Order; kind: 'preview' | 'original'; version?: number }) {
  const { db } = useStore()
  const [files, setFiles] = useState<OrderAsset[] | undefined>()
  const [filesError, setFilesError] = useState(false)
  const [attempt, retry] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  useEffect(() => {
    let alive = true
    setFiles(undefined); setFilesError(false)
    void listOrderAssets(o.code).then(result => { if (alive) setFiles(result) }, () => { if (alive) setFilesError(true) })
    return () => { alive = false }
  }, [o.code, o.version, o.job, o.status, attempt])
  if (filesError) return <div className="grid gap-2"><p role="alert">Không tải được danh sách tệp.</p><Btn onClick={() => retry(previous => previous + 1)}>Thử tải lại tệp</Btn></div>
  if (!files) return <p role="status">Đang tải danh sách tệp…</p>
  const selected = files.filter(f => f.kind === kind && (version === undefined || f.version === version))
  return <section className="grid gap-3">{error && <p role="alert" className="text-xs text-warn">{error} Bạn có thể chọn tệp để thử lại.</p>}
    {!selected.length ? <Empty text={kind === 'preview' ? 'Chưa có bản nháp được gửi duyệt.' : 'Studio chưa tải tệp bàn giao.'} cta={<a className="inline-flex items-center min-h-11 text-accent" href={db.session.admin ? "#/admin/viec" : "#/app/chat"}>{db.session.admin ? "Mở Sản xuất" : "Mở Trợ lý"}</a>} /> : <ul className="divide-y divide-line border-y border-line">{selected.map(f => <li key={f.id} className="flex items-center gap-3 py-3"><Icon name="file" /><span className="flex-1 min-w-0"><span className="block text-sm break-words">{f.label}</span><span className="text-xs text-ink-3">v{f.version} · {(f.filesize / 1024).toFixed(0)} KB · {f.filename}</span></span><Btn size="s" disabled={Boolean(busy)} onClick={async () => { setBusy(f.id); setError(''); try { const result = await getOrderAssetUrl({ code: o.code, asset: f.id }); if (kind === 'preview') window.open(result.url, '_blank', 'noopener,noreferrer'); else { const link = document.createElement('a'); link.href = result.url; link.download = f.filename; link.click() } } catch (e) { setError(e instanceof Error ? e.message : 'Không mở được tệp.') } finally { setBusy('') } }}><Icon name={kind === 'preview' ? 'eye' : 'down'} />{kind === 'preview' ? 'Xem bản nháp' : 'Tải về'}</Btn></li>)}</ul>}
  </section>
}

/** Files an AgentRun run wrote back. Internal only: staff open, promote to the next draft, or discard. */
export function AgentDraftList({ o, canUse, onChanged }: { o: Order; canUse: boolean; onChanged: () => void }) {
  const [files, setFiles] = useState<OrderAsset[] | undefined>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    void listOrderAssets(o.code).then(result => { if (alive) setFiles(result.filter(f => f.kind === 'agent-draft')) }, () => { if (alive) setFiles([]) })
    return () => { alive = false }
  }, [o.code, o.version, o.job, attempt])
  if (!files?.length) return null
  const act = async (id: string, fn: () => Promise<unknown>) => { setBusy(id); setError(''); try { await fn(); setAttempt(n => n + 1); onChanged() } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được.') } finally { setBusy('') } }
  return <section className="grid gap-2 rounded-r2 border border-line bg-soft/60 p-3" aria-label="Tệp agent tạo">
    <header><h4 className="text-sm font-medium">Tệp agent tạo ({files.length})</h4><p className="text-xs text-ink-3">Chỉ Studio thấy. Khách chỉ nhận khi bạn dùng tệp làm bản nháp và gửi duyệt.</p></header>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <ul className="divide-y divide-line border-y border-line">{files.map(f => <li key={f.id} className="grid gap-2 py-2.5 sm:flex sm:items-center">
      <span className="flex min-w-0 flex-1 items-start gap-2"><Icon name="file" /><span className="min-w-0"><span className="block text-sm break-words">{f.filename || f.label}</span><span className="block text-xs text-ink-3 break-all">{f.source && f.source !== f.filename ? `${f.source} · ` : ''}{Math.max(1, Math.round(f.filesize / 1024)).toLocaleString('vi-VN')} KB · {f.mimeType}</span></span></span>
      <span className="flex flex-wrap gap-1.5 sm:shrink-0">
        <Btn size="s" disabled={Boolean(busy)} onClick={() => void act(f.id, async () => { const r = await getOrderAssetUrl({ code: o.code, asset: f.id }); window.open(r.url, '_blank', 'noopener,noreferrer') })}><Icon name="eye" />Xem</Btn>
        {canUse && <Btn size="s" kind="primary" disabled={Boolean(busy)} onClick={() => void act(f.id, () => promoteAgentDraftAsset({ code: o.code, asset: f.id }))}>Dùng làm bản nháp</Btn>}
        <Btn size="s" kind="danger" disabled={Boolean(busy)} onClick={() => void act(f.id, () => discardAgentDraftAsset({ code: o.code, asset: f.id }))}>Bỏ</Btn>
      </span>
    </li>)}</ul>
  </section>
}

export default function OrderDelivery({ o }: { o: Order }) {
  const { db, syncApp } = useStore()
  const staffId = db.session.admin && canStaff(db, 'work.manage') && canStaff(db, 'agents.read') && db.settings?.aiEnabled !== false ? db.session.member : undefined
  const preferenceKey = staffId ? `workos:revision-ai:v1:${staffId}` : null
  const [preference, setPreference] = useState<{ key: string; enabled: boolean } | null>(null)
  const [aiStatus, setAiStatus] = useState('')
  const [aiError, setAiError] = useState('')
  const submitting = useRef(false)
  const autoSend = Boolean(preferenceKey && preference?.key === preferenceKey && preference.enabled)
  useEffect(() => {
    if (!preferenceKey) return
    let enabled = false
    try { enabled = localStorage.getItem(preferenceKey) === 'true' } catch { }
    setPreference({ key: preferenceKey, enabled })
  }, [preferenceKey])
  const setAutoSend = (enabled: boolean) => {
    if (!preferenceKey) return
    setPreference({ key: preferenceKey, enabled })
    try { localStorage.setItem(preferenceKey, String(enabled)) } catch { }
  }
  const [kind, setKind] = useState<'preview' | 'original'>('preview')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [syncFailed, setSyncFailed] = useState(false)
  const reviewers = db.staff.filter(member => member.active && hasStaffPermission({ ...member, collection: 'users' }, 'approvals.manage'))
  const refreshApp = async () => {
    try { await syncApp(); setSyncFailed(false) } catch { setSyncFailed(true) }
  }
  async function perform(action: () => Promise<unknown>, message: string) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await action(); setRefresh(n => n + 1); setNotice(message); await refreshApp() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không lưu được.') }
    finally { setBusy(false) }
  }
  const canSubmit = o.status === 'active' && ['queued', 'assigned', 'running', 'revision_requested'].includes(o.job)
  const canUpload = o.status !== 'canceled' && o.status !== 'awaiting_deposit' && (kind === 'original' || canSubmit)
  const submitDraft = async () => {
    if (busy || submitting.current) return
    submitting.current = true
    setAiStatus(''); setAiError('')
    try {
      await perform(async () => {
        await submitOrderDraft(o.code)
        if (!autoSend || o.version < 1) return
        setAiStatus('Đã tạo bản sửa. Đang gửi AI kiểm tra…')
        try {
          const [agent] = await listReviewAgents(o.code)
          if (!agent) throw new Error('Chưa có agent được bật.')
          await sendReviewToAgent(o.code, agent.id, o.version + 1)
          setAiStatus('AI đã xử lý yêu cầu kiểm tra. Kết quả cần nhân sự duyệt trước khi gửi khách.')
        } catch (error) {
          setAiStatus('')
          setAiError(`Đã tạo bản sửa nhưng chưa xác nhận AI kiểm tra: ${error instanceof Error ? error.message : 'Bạn kiểm tra nhật ký AI trước khi gửi lại.'}`)
        }
      }, 'Đã gửi bản nháp chờ chuyên viên duyệt.')
    } finally { submitting.current = false }
  }
  return <section className="grid gap-3 border-y border-line py-4"><h3 className="text-sm">Bản nháp & bàn giao</h3>
    <label className="grid gap-1 text-[13px]">Người duyệt<select className="h-10 border border-line rounded-r bg-background px-2" value={o.reviewer ?? ''} disabled={busy} onChange={e => { if (e.target.value) void perform(() => assignOrderReviewer({ code: o.code, reviewer: e.target.value }), 'Đã phân công người duyệt.') }}><option value="" disabled>Chưa phân công</option>{o.reviewer && !reviewers.some(member => member.id === o.reviewer) && <option value={o.reviewer} disabled>Người duyệt không còn khả dụng</option>}{reviewers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    {!reviewers.length && <p className="text-xs text-ink-3">Chưa có nhân sự khả dụng. Bạn có thể nhờ quản trị viên cấp quyền duyệt.</p>}
    <div className="flex gap-2" role="group" aria-label="Loại tệp">{(['preview', 'original'] as const).map(k => <Btn key={k} size="s" kind={kind === k ? 'primary' : 'plain'} disabled={busy} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'preview' ? 'Bản nháp' : 'Tệp gốc'}</Btn>)}</div>
    <label className="grid gap-1 text-[13px]">Tên tệp bàn giao<input className="h-10 border border-line rounded-r bg-background px-2" value={label} maxLength={160} disabled={busy} onChange={e => setLabel(e.target.value)} /></label>
    <label className="grid gap-1 text-[13px]">Tải tệp (tối đa 10 MB)<FileInput aria-label="Tải tệp đơn hàng" accept=".png,.jpg,.jpeg,.webp,.pdf,.mp4,.zip,.txt" disabled={busy || !canUpload || label.trim().length < 2} onChange={event => {
      const file = event.currentTarget.files?.[0]
      event.currentTarget.value = ''
      if (!file) return
      if (file.size === 0 || file.size > 10_000_000) { setError('Bạn hãy chọn tệp có nội dung, không quá 10 MB.'); return }
      void perform(async () => {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Không đọc được tệp. Bạn hãy chọn lại.'))
          reader.onerror = reader.onabort = () => reject(new Error('Không đọc được tệp. Bạn hãy chọn lại.'))
          reader.readAsDataURL(file)
        })
        const durationSec = await readVideoDuration(file)
        await uploadOrderAsset({ code: o.code, kind, label, durationSec, upload: { name: file.name, type: file.type === 'application/x-zip-compressed' ? 'application/zip' : file.type, dataUrl } })
      }, 'Đã tải tệp.')
    }} /></label>
    {!canUpload && <p className="text-xs text-ink-3">Không thể tải loại tệp này ở bước hiện tại.</p>}
    {busy && <p role="status">Đang xử lý bản nháp và tệp…</p>}
    {syncFailed && <div role="alert">Đã lưu, nhưng chưa tải được trạng thái mới. <Btn disabled={busy} onClick={() => void refreshApp()}>Tải lại trạng thái</Btn></div>}
    {canSubmit && o.version > 0 && preferenceKey && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={autoSend} disabled={busy} onChange={event => setAutoSend(event.target.checked)} />Gửi AI kiểm tra ngay sau khi tạo bản sửa</label>}
    {canSubmit && <Btn kind="primary" disabled={busy || syncFailed} onClick={() => void submitDraft()}><Icon name="eye" />Gửi bản nháp chờ duyệt</Btn>}
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}{notice && <p role="status" className="text-xs text-ok">{notice}</p>}
    {aiStatus && <p role="status" className="text-xs text-ink-2">{aiStatus}</p>}{aiError && <p role="alert" className="text-xs text-warn">{aiError}</p>}
    <AgentDraftList key={`${refresh}-agent`} o={o} canUse={canSubmit} onChanged={() => setRefresh(n => n + 1)} />
    <OrderFileList key={`${refresh}-preview`} o={o} kind="preview" /><OrderFileList key={`${refresh}-original`} o={o} kind="original" />
  </section>
}