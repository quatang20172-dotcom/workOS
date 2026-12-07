// Kết nối: catalog of integrations (existing + coming), connected instances with health, agent permissions, and one log.
// Configuration stays on the owning screens (Runtime, agent tools, Cài đặt); this hub links there and never shows secrets.
import { useEffect, useMemo, useState } from 'react'
import { checkIntegration, disconnectIntegration, getIntegrationsHub } from '@/workos/actions/integrations'
import { GROUPS, STATUS_LABEL, STATUS_TONE, filterCards, type HubCard, type HubConnection, type HubEvent, type IntegrationStatus, type IntegrationsHub } from '@/workos/lib/integrations'
import { AsyncState, Btn, ConfirmDialog, DataTable, EmptyState, FilterChips, Icon, Input, ListToolbar, Modal, Page, PageHead, StatRow, StatusBadge } from '../../ui'

type View = 'catalog' | 'connected' | 'agents' | 'log'
const BASE = '#/admin/ket-noi'
const time = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

function useHub() {
  const [data, setData] = useState<IntegrationsHub | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    setError('')
    getIntegrationsHub().then(d => { if (alive) setData(d) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được danh sách kết nối.') })
    return () => { alive = false }
  }, [attempt])
  return { data, error, reload: () => setAttempt(n => n + 1) }
}

export default function Integrations({ view }: { view: View }) {
  const { data, error, reload } = useHub()
  return <AsyncState loading={!data && !error} error={error || undefined} onRetry={reload} loadingLabel="Đang tải kết nối…">
    {data && (view === 'catalog' ? <Catalog data={data} reload={reload} />
      : view === 'connected' ? <Connected data={data} reload={reload} />
      : view === 'agents' ? <Agents data={data} />
      : <Log data={data} />)}
  </AsyncState>
}

function VaultNote({ data }: { data: IntegrationsHub }) {
  return <p className={`flex items-start gap-2 rounded-r2 border px-3 py-2.5 text-ui ${data.vault.ready ? 'border-line bg-white text-ink-2' : 'border-warn bg-warn-soft text-warn-ink'}`}>
    <Icon name="shield" size={16} className="mt-0.5 flex-none" /><span>{data.vault.message}</span>
  </p>
}

// ── Catalog ────────────────────────────────────────────────────────────────
function Catalog({ data, reload }: { data: IntegrationsHub; reload: () => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'' | IntegrationStatus>('')
  const [open, setOpen] = useState<HubCard | null>(null)
  const count = (s: IntegrationStatus) => data.cards.filter(c => c.status === s).length
  const visible = useMemo(() => filterCards(data.cards, query, status), [data.cards, query, status])
  return <Page max={1280}>
    <PageHead title="Kết nối" sub="Mọi tích hợp của Studio ở một nơi: đang chạy gì, lỗi ở đâu, và bạn cần chuẩn bị gì cho phần sắp có." />
    <StatRow items={[
      { label: 'Đang hoạt động', value: count('active'), href: `${BASE}/da-ket-noi` },
      { label: 'Cần thao tác của bạn', value: count('needs_action') + count('not_connected'), hint: 'chưa kết nối hoặc thiếu cấu hình' },
      { label: 'Lỗi', value: count('error'), href: `${BASE}/da-ket-noi` },
      { label: 'Sắp có', value: count('soon'), hint: 'xem phần cần chuẩn bị' },
    ]} />
    <VaultNote data={data} />
    <ListToolbar
      search={<Input aria-label="Tìm kết nối" placeholder="Tìm theo tên hoặc việc cần chuẩn bị" value={query} onChange={e => setQuery(e.target.value)} />}
      filters={<FilterChips label="Trạng thái" value={status} onChange={setStatus} items={[
        { id: '', label: 'Tất cả', count: data.cards.length },
        ...(['active', 'error', 'needs_action', 'not_connected', 'paused', 'soon'] as IntegrationStatus[]).map(s => ({ id: s, label: STATUS_LABEL[s], count: count(s) })).filter(i => i.count),
      ]} />}
    />
    {!visible.length && <EmptyState title="Không có kết nối phù hợp." hint="Bạn thử bỏ bộ lọc hoặc tìm từ khác." />}
    {GROUPS.map(g => {
      const cards = visible.filter(c => c.group === g.id)
      if (!cards.length) return null
      return <section key={g.id} className="grid gap-3" aria-label={g.label}>
        <header><h2 className="text-sm font-medium">{g.label}</h2><p className="text-xs text-ink-3">{g.hint}</p></header>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(c => <li key={c.id} className="grid content-start gap-2 rounded-r2 border border-line bg-white p-4 min-w-0">
            <div className="flex items-start gap-2"><h3 className="flex-1 min-w-0 text-ui font-medium">{c.name}</h3><StatusBadge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</StatusBadge></div>
            <p className="text-ui text-ink-2">{c.value}</p>
            {c.status !== 'soon' && <p className="text-xs text-ink-3">{c.instances ? `${c.instances} kết nối · ` : ''}{c.detail}</p>}
            {(c.status === 'soon' || c.status === 'not_connected' || c.status === 'needs_action') && <div className="rounded-r bg-soft px-3 py-2 text-xs text-ink-2">
              <p className="font-medium text-ink">Cần chuẩn bị</p>
              <ul className="mt-1 grid gap-0.5 list-disc pl-4">{c.setup.map(s => <li key={s}>{s}</li>)}</ul>
            </div>}
            <div className="flex flex-wrap gap-2 pt-1">
              <Btn size="s" onClick={() => setOpen(c)}>Chi tiết</Btn>
              {c.manageHref && !c.soon && <a className="inline-flex items-center min-h-8 px-2 text-ui text-accent hover:underline" href={c.manageHref}>{c.manageLabel ?? 'Mở cấu hình'}</a>}
            </div>
          </li>)}
        </ul>
      </section>
    })}
    {open && <CardDetail card={open} connections={data.connections.filter(c => c.catalogId === open.id)} onClose={() => setOpen(null)} onChanged={reload} />}
  </Page>
}

function CardDetail({ card, connections, onClose, onChanged }: { card: HubCard; connections: HubConnection[]; onClose: () => void; onChanged: () => void }) {
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState('')
  async function check(id: string) {
    setBusy(id); setResult('')
    try { const r = await checkIntegration(id); setResult(`${r.ok ? 'Thành công' : 'Chưa đạt'}: ${r.message}`); onChanged() } catch (e) { setResult(e instanceof Error ? e.message : 'Không kiểm tra được.') } finally { setBusy('') }
  }
  return <Modal wide title={card.name} onClose={onClose}>
    <div className="grid gap-3 text-ui">
      <div className="flex items-center gap-2"><StatusBadge tone={STATUS_TONE[card.status]}>{STATUS_LABEL[card.status]}</StatusBadge>{card.soon && <span className="text-xs text-ink-3">Chưa xây dựng trong WorkOS.</span>}</div>
      <p className="text-ink-2">{card.value}</p>
      <div><h3 className="text-xs font-medium text-ink-3 uppercase">Các bước chuẩn bị</h3><ol className="mt-1 grid gap-1 list-decimal pl-5">{card.setup.map(s => <li key={s}>{s}</li>)}</ol></div>
      {(card.reads || card.writes) && <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ui">
        {card.reads && <><dt className="text-ink-3">Đọc</dt><dd>{card.reads}</dd></>}
        {card.writes && <><dt className="text-ink-3">Ghi</dt><dd>{card.writes}</dd></>}
      </dl>}
      {!!connections.length && <div className="grid gap-2"><h3 className="text-xs font-medium text-ink-3 uppercase">Kết nối hiện có</h3>
        {connections.map(c => <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-r border border-line px-3 py-2">
          <span className="flex-1 min-w-0 max-sm:basis-full"><span className="font-medium">{c.name}</span><span className="block text-xs text-ink-3">{c.label}{c.secretHint ? ` · khóa ${c.secretHint}` : ''}</span></span>
          <StatusBadge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</StatusBadge>
          {c.canCheck && <Btn size="s" disabled={!!busy} onClick={() => void check(c.id)}>{busy === c.id ? 'Đang kiểm tra…' : 'Kiểm tra lại'}</Btn>}
        </div>)}
      </div>}
      {result && <p role="status" className="rounded-r bg-soft px-3 py-2">{result}</p>}
      <div className="flex flex-wrap gap-2 justify-end">{card.manageHref && !card.soon && <a className="inline-flex items-center min-h-9 px-3 rounded-r bg-accent text-white text-ui" href={card.manageHref}>{card.manageLabel ?? 'Mở cấu hình'}</a>}<Btn onClick={onClose}>Đóng</Btn></div>
    </div>
  </Modal>
}

// ── Connected ──────────────────────────────────────────────────────────────
function Connected({ data, reload }: { data: IntegrationsHub; reload: () => void }) {
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState<HubConnection | null>(null)
  const [filter, setFilter] = useState<'' | 'problem'>('')
  const rows = data.connections.filter(c => !filter || ['error', 'needs_action', 'paused'].includes(c.status))
  async function check(c: HubConnection) {
    setBusy(c.id); setNotice('')
    try { const r = await checkIntegration(c.id); setNotice(`${c.name}: ${r.ok ? 'kết nối tốt' : 'chưa đạt'} — ${r.message}`); reload() } catch (e) { setNotice(e instanceof Error ? e.message : 'Không kiểm tra được.') } finally { setBusy('') }
  }
  return <Page max={1280}>
    <PageHead title="Đã kết nối" sub="Sức khỏe từng kết nối. Khóa chỉ hiện 4 ký tự cuối; giá trị thật nằm mã hóa trên máy chủ." end={<Btn onClick={reload}><Icon name="refresh" size={14} />Tải lại</Btn>} />
    <FilterChips label="Lọc" value={filter} onChange={setFilter} items={[{ id: '', label: 'Tất cả', count: data.connections.length }, { id: 'problem', label: 'Cần xem', count: data.connections.filter(c => ['error', 'needs_action', 'paused'].includes(c.status)).length }]} />
    {notice && <p role="status" className="rounded-r2 border border-line bg-white px-3 py-2 text-ui">{notice}</p>}
    <DataTable<HubConnection> label="Kết nối" rows={rows} rowKey={c => c.id} columns={[
      { key: 'name', header: 'Kết nối', minWidth: 200, mobile: 'title', render: c => <span className="font-medium">{c.name}</span>, secondary: c => <span className="text-ink-3">{c.label}{c.scopes.length ? ` · ${c.scopes.slice(0, 3).join(', ')}` : ''}</span> },
      { key: 'status', header: 'Trạng thái', minWidth: 140, render: c => <StatusBadge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</StatusBadge>, secondary: c => <span className="text-ink-3">{c.detail}</span> },
      { key: 'key', header: 'Khóa', minWidth: 120, nowrap: true, render: c => c.secretHint ? <code className="text-xs">{c.secretHint}</code> : <span className="text-ink-3">—</span>, secondary: c => c.serverManaged ? <span className="text-ink-3">qua máy chủ</span> : null },
      { key: 'check', header: 'Kiểm tra gần nhất', minWidth: 150, nowrap: true, render: c => time(c.lastCheckAt), secondary: c => c.latencyMs ? <span className="text-ink-3">{c.latencyMs} ms</span> : null },
      { key: 'error', header: 'Lỗi gần nhất', minWidth: 200, render: c => c.lastError ? <span className="text-danger-ink">{c.lastError}</span> : <span className="text-ink-3">Không có</span> },
      { key: 'actions', header: 'Thao tác', minWidth: 230, render: c => <div className="flex flex-wrap gap-1.5">
        {c.canCheck && <Btn size="s" disabled={!!busy} onClick={() => void check(c)}>{busy === c.id ? 'Đang kiểm tra…' : 'Kiểm tra lại'}</Btn>}
        {c.canDisconnect && <Btn size="s" kind="danger" disabled={!!busy} onClick={() => setConfirm(c)}>{c.kind === 'runtime' ? 'Tạm dừng' : 'Ngắt'}</Btn>}
        {c.manageHref && <a className="inline-flex items-center min-h-8 px-1 text-ui text-accent hover:underline" href={c.manageHref}>Cấu hình</a>}
      </div> },
    ]} empty={<EmptyState title="Chưa có kết nối nào." hint="Bạn mở Danh mục để xem những gì có thể kết nối và cần chuẩn bị gì." />} />
    {confirm && <ConfirmDialog danger title={confirm.kind === 'runtime' ? `Tạm dừng ${confirm.name}?` : `Ngắt ${confirm.name}?`} confirmLabel={confirm.kind === 'runtime' ? 'Tạm dừng' : 'Ngắt và xóa khóa'} busy={busy === confirm.id}
      onClose={() => setConfirm(null)}
      onConfirm={async () => {
        setBusy(confirm.id)
        try { const r = await disconnectIntegration(confirm.id); setNotice(r.message); setConfirm(null); reload() } catch (e) { setNotice(e instanceof Error ? e.message : 'Không thực hiện được.'); setConfirm(null) } finally { setBusy('') }
      }}>
      <p className="text-ui text-ink-2">{confirm.kind === 'runtime' ? 'Agent trên runtime này ngừng nhận việc và lượt đang chạy bị dừng. Bạn bật lại ở Studio AI › Runtime sau khi kiểm tra kết nối.' : 'Khóa đã lưu bị xóa và mọi agent ngừng dùng công cụ của máy chủ này. Quyền agent được giữ để bạn kết nối lại.'}</p>
    </ConfirmDialog>}
  </Page>
}

// ── Agent permissions ──────────────────────────────────────────────────────
function Agents({ data }: { data: IntegrationsHub }) {
  return <Page max={1280}>
    <PageHead title="Quyền cho agent" sub="Agent nào dùng được công cụ nào. Công cụ ghi dữ liệu luôn chờ bạn duyệt từng lần." end={<a className="inline-flex items-center min-h-9 px-3 rounded-r bg-accent text-white text-ui" href="#/admin/agent/agent">Sửa quyền</a>} />
    {!data.agents.length && <EmptyState title="Chưa có agent." hint="Bạn tạo agent ở Studio AI rồi cấp công cụ cho từng agent." />}
    <ul className="grid gap-3 lg:grid-cols-2">
      {data.agents.map(a => <li key={a.id} className="grid content-start gap-2 rounded-r2 border border-line bg-white p-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2"><h2 className="flex-1 min-w-0 text-ui font-medium">{a.name}</h2><StatusBadge tone={a.directTools ? 'ok' : 'info'}>{a.runtime}</StatusBadge></div>
        <p className="text-xs text-ink-3">{a.note}</p>
        {a.grants.length ? <ul className="grid divide-y divide-line rounded-r border border-line">
          {a.grants.map(g => <li key={`${g.connection}-${g.tool}`} className={`flex flex-wrap items-center gap-2 px-3 py-2 text-ui ${a.directTools ? '' : 'opacity-60'}`}>
            <span className="flex-1 min-w-0"><code className="text-xs">{g.tool}</code><span className="block text-xs text-ink-3">{g.connectionName}</span></span>
            <StatusBadge tone={!g.enabled ? 'neutral' : g.mode === 'read' ? 'ok' : 'warn'}>{!g.enabled ? 'Tắt' : g.mode === 'read' ? 'Được đọc' : 'Cần duyệt'}</StatusBadge>
          </li>)}
        </ul> : <p className="text-ui text-ink-3">Chưa cấp công cụ nào.</p>}
      </li>)}
    </ul>
  </Page>
}

// ── Log ────────────────────────────────────────────────────────────────────
const SOURCE_LABEL: Record<HubEvent['source'], string> = { tool: 'Gọi công cụ', check: 'Kiểm tra', file: 'Tệp agent', notify: 'Thông báo', config: 'Cấu hình' }
const EVENT_TONE: Record<HubEvent['status'], 'ok' | 'danger' | 'warn' | 'neutral'> = { ok: 'ok', error: 'danger', pending: 'warn', info: 'neutral' }
const EVENT_LABEL: Record<HubEvent['status'], string> = { ok: 'Thành công', error: 'Lỗi', pending: 'Đang chờ', info: 'Ghi nhận' }
function Log({ data }: { data: IntegrationsHub }) {
  const [source, setSource] = useState<'' | HubEvent['source']>('')
  const rows = data.events.filter(e => !source || e.source === source)
  return <Page max={1280}>
    <PageHead title="Nhật ký kết nối" sub="Gọi công cụ, kiểm tra, tệp gửi/nhận với agent và thông báo đã gửi — 200 dòng mới nhất. Không ghi khóa hay nội dung bí mật." />
    <FilterChips label="Nguồn" value={source} onChange={setSource} items={[{ id: '', label: 'Tất cả', count: data.events.length }, ...(Object.keys(SOURCE_LABEL) as HubEvent['source'][]).map(s => ({ id: s, label: SOURCE_LABEL[s], count: data.events.filter(e => e.source === s).length }))]} />
    <DataTable<HubEvent> label="Nhật ký kết nối" rows={rows} rowKey={e => e.id} columns={[
      { key: 'at', header: 'Thời gian', minWidth: 150, nowrap: true, mobile: 'title', render: e => time(e.at) },
      { key: 'source', header: 'Loại', minWidth: 120, render: e => SOURCE_LABEL[e.source], secondary: e => <span className="text-ink-3 break-all">{e.integration}</span> },
      { key: 'status', header: 'Kết quả', minWidth: 110, render: e => <StatusBadge tone={EVENT_TONE[e.status]}>{EVENT_LABEL[e.status]}</StatusBadge> },
      { key: 'summary', header: 'Nội dung', minWidth: 280, render: e => e.summary },
    ]} empty={<EmptyState title="Chưa có hoạt động." hint="Khi agent gọi công cụ, bạn kiểm tra kết nối hoặc agent gửi/nhận tệp, nhật ký sẽ hiện ở đây." />} />
  </Page>
}
