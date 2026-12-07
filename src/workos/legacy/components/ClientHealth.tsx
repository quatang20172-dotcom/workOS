// Client health UI (research #5): badge, detail card, dashboard "Khách cần chăm" box and the reorder draft.
// The reorder draft is text for staff to copy and send themselves — nothing here sends a message.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getClientHealth } from '@/workos/actions/insights'
import { HEALTH_LABEL, HEALTH_TONE, clientHealthAll, needsCare, reorderDraft, type ClientHealth } from '@/workos/lib/client-health'
import { findService } from '../lib/catalog'
import { navigate } from '../router'
import { canStaff, useStore } from '../store'
import { Box, Btn, Empty, ErrorState, Icon, Modal, StatusBadge, useLoadTimeout } from '../ui'

/** Loads health facts once (customers.read only) and scores every customer with an order. */
export function useClientHealth() {
  const { db } = useStore()
  const allowed = canStaff(db, 'customers.read')
  const [list, setList] = useState<ClientHealth[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!allowed) return
    let alive = true
    setError('')
    getClientHealth().then(facts => { if (alive) setList(clientHealthAll(facts)) })
      .catch(() => { if (alive) setError('Không tải được sức khỏe khách hàng.') })
    return () => { alive = false }
  }, [allowed, revision])
  const byId = useMemo(() => new Map((list ?? []).map(h => [h.customer, h])), [list])
  const reload = useCallback(() => setRevision(v => v + 1), [])
  return { allowed, list, byId, error, reload, loading: allowed && !list && !error }
}

export function HealthBadge({ health }: { health: ClientHealth | undefined }) {
  if (!health) return <span className="text-xs text-ink-3" title="Chưa có đơn nên chưa chấm điểm">—</span>
  const why = health.reasons.length ? health.reasons.map(r => r.text).join(' · ') : 'Không có dấu hiệu cần lưu ý'
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={why}>
    <StatusBadge tone={HEALTH_TONE[health.level]} label={`${HEALTH_LABEL[health.level]} · ${health.score}`} />
    {health.reorderDue && <span className="text-xs text-ink-3">Đến hạn đặt lại</span>}
  </span>
}

function lastServiceName(orders: { customer: string; service: string; createdAt: number; status: string }[], customer: string) {
  const last = orders.filter(o => o.customer === customer && o.status !== 'canceled').sort((a, b) => b.createdAt - a.createdAt)[0]
  return last ? (findService(last.service)?.name ?? '') : ''
}

/** Editable reorder nudge. "Sao chép" copies, "Mở hội thoại" opens the chat; staff send it themselves. */
export function ReorderDraftModal({ health, onClose }: { health: ClientHealth; onClose: () => void }) {
  const { db } = useStore()
  const [text, setText] = useState(() => reorderDraft(health.name, { daysSinceLast: health.daysSinceLast, lastService: lastServiceName(db.orders ?? [], health.customer) }))
  const [copied, setCopied] = useState('')
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('Đã sao chép. Bạn dán vào hội thoại để gửi.') }
    catch { setCopied('Không sao chép được. Bạn hãy chọn và sao chép thủ công.') }
  }
  return <Modal title={`Lời mời đặt lại · ${health.name}`} onClose={onClose} wide>
    <p className="text-xs text-ink-3">Bản nháp chưa được gửi. Bạn chỉnh nội dung, sao chép rồi tự gửi trong hội thoại với khách.</p>
    <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Nội dung</span>
      <textarea aria-label="Nội dung lời mời đặt lại" rows={6} maxLength={2000} value={text} onChange={e => { setText(e.target.value); setCopied('') }} className="border border-line rounded-r p-2 text-[13px] outline-none resize-y" />
    </label>
    <p role="status" className={copied ? 'text-xs text-ok-ink' : 'sr-only'}>{copied}</p>
    <div className="flex gap-2 justify-end flex-wrap">
      <Btn onClick={copy} disabled={!text.trim()}><Icon name="file" size={14} />Sao chép</Btn>
      <Btn kind="primary" onClick={() => { onClose(); navigate(`/admin/hop-thu/hoi-thoai/${encodeURIComponent(health.customer)}`) }}><Icon name="chat" size={14} />Mở hội thoại</Btn>
    </div>
  </Modal>
}

/** Health card on the customer detail page, with the reasons behind the score. */
export function ClientHealthCard({ customer }: { customer: string }) {
  const { allowed, byId, error, reload, loading } = useClientHealth()
  const [draft, setDraft] = useState(false)
  if (!allowed) return null
  const h = byId.get(customer)
  return <section aria-label="Sức khỏe khách hàng" className="grid gap-2 border border-line rounded-r2 p-3">
    <div className="flex items-center gap-2 flex-wrap">
      <h3 className="text-sm font-medium flex-1">Sức khỏe khách hàng</h3>
      {h && <HealthBadge health={h} />}
    </div>
    {error ? <ErrorState message={error} onRetry={reload} />
      : loading ? <p role="status" className="text-xs text-ink-3">Đang chấm điểm…</p>
      : !h ? <p className="text-[13px] text-ink-3">Chưa có đơn nên chưa chấm điểm.</p>
      : <>
        {h.reasons.length === 0 ? <p className="text-[13px] text-ink-2">Không có dấu hiệu cần lưu ý: đặt đơn đều, thanh toán và phản hồi đúng hẹn.</p>
          : <ul className="grid gap-1 text-[13px] max-w-xl">{h.reasons.map(r => <li key={r.text} className="flex gap-2"><span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{r.text}</span><span className="tabular-nums text-xs text-ink-3 shrink-0">−{r.points}</span></li>)}</ul>}
        <p className="text-xs text-ink-3">{h.orders} đơn{h.daysSinceLast !== null ? ` · đơn gần nhất ${h.daysSinceLast} ngày trước` : ''}{h.cadenceDays ? ` · thường ${h.cadenceDays} ngày/lần` : ''}{h.openOrders ? ` · ${h.openOrders} đơn đang làm` : ''}</p>
        {h.reorderDue && <div><Btn size="s" onClick={() => setDraft(true)}><Icon name="chat" size={14} />Soạn lời mời đặt lại</Btn></div>}
      </>}
    {draft && h && <ReorderDraftModal health={h} onClose={() => setDraft(false)} />}
  </section>
}

/** Dashboard box: customers that are not "Ổn" or are due to reorder, most at risk first. */
export function CareCustomersBox() {
  const { allowed, list, error, reload, loading } = useClientHealth()
  const timedOut = useLoadTimeout(loading)
  const [draft, setDraft] = useState<ClientHealth | null>(null)
  if (!allowed) return null
  const care = (list ?? []).filter(needsCare)
  return <Box title="Khách cần chăm" count={list ? care.length : undefined} action={<a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/khach-hang/danh-sach?suc-khoe=can-cham">Xem tất cả</a>}>
    {error || timedOut ? <div className="p-3"><ErrorState message={error || 'Không tải được sức khỏe khách hàng: máy chủ phản hồi quá lâu.'} onRetry={reload} /></div>
      : loading ? <p role="status" className="px-4 py-3 text-ui text-ink-3">Đang chấm điểm khách hàng…</p>
      : care.length === 0 ? <Empty text="Chưa có khách cần chăm." hint="Khách chậm đặt lại, chậm thanh toán hoặc đánh giá thấp sẽ hiện ở đây." />
      : <ul>{care.slice(0, 5).map(h => <li key={h.customer} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 max-sm:px-3 py-3 border-t border-line first:border-0 text-sm">
        <div className="flex-1 min-w-[12rem]">
          <a href={`#/admin/khach-hang/${encodeURIComponent(h.customer)}/thong-tin`} className="font-medium hover:underline underline-offset-4">{h.name}</a>
          <p className="text-xs text-ink-3 [overflow-wrap:anywhere]">{h.reasons[0]?.text ?? 'Đến hạn đặt lại'}</p>
        </div>
        <HealthBadge health={h} />
        {h.reorderDue && <Btn size="s" aria-label={`Soạn lời mời đặt lại cho ${h.name}`} onClick={() => setDraft(h)}>Soạn lời mời</Btn>}
      </li>)}</ul>}
    {draft && <ReorderDraftModal health={draft} onClose={() => setDraft(null)} />}
  </Box>
}
