import { useEffect, useState } from 'react'
import { importKnowledgeDocument, listKnowledgeSources, reviewKnowledgeSource, saveKnowledgeSource, testKnowledgeRetrieval, testKnowledgeSource } from '@/workos/actions/knowledge'
import { KNOWLEDGE_FILE_MAX_BYTES, knowledgeFileAccept, knowledgeScopes, matchesKnowledgeSearch, sourceKinds, type KnowledgeHit, type KnowledgeSource } from '@/workos/lib/knowledge'
import { AsyncState, Btn, EmptyState } from '../ui'
import { moduleArea, moduleField } from './ModuleWorkspace'

const scopeLabels = { studio: 'Studio', customer: 'Khách hàng', brand: 'Thương hiệu', agent: 'Agent' }
const statusLabels = { proposed: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', archived: 'Lưu trữ' }
const kindLabels = { text: 'Văn bản', url: 'URL', file: 'Tệp', faq: 'Hỏi đáp', process: 'Quy trình', style: 'Phong cách' }
const formatLabels = { pdf: 'PDF', docx: 'Word (DOCX)', xlsx: 'Excel (XLSX)', text: 'Văn bản' }
const fileSize = (n: number) => n >= 1048576 ? `${(n / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024)).toLocaleString('vi-VN')} KB`
function fileDetails(f: NonNullable<KnowledgeSource['file']>) {
  return [f.name, formatLabels[f.format], f.pages ? `${f.pages} trang` : '', f.sheets?.length ? `${f.sheets.length} trang tính` : '', fileSize(f.size), `${f.chars.toLocaleString('vi-VN')} ký tự`, f.truncated ? 'đã cắt ở 100.000 ký tự' : ''].filter(Boolean).join(' · ')
}
const readBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
  reader.onerror = () => reject(new Error('Không đọc được tệp.'))
  reader.readAsDataURL(file)
})
type Library = Awaited<ReturnType<typeof listKnowledgeSources>>
export function KnowledgeLibrary({ portal = false, agentId }: { portal?: boolean; agentId?: string }) {
  const [data, setData] = useState<Library>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [agentFilter, setAgentFilter] = useState(agentId ?? '')
  const [statusFilter, setStatusFilter] = useState('')
  const [scope, setScope] = useState<KnowledgeSource['scope']>(portal ? 'customer' : 'studio')
  const [owner, setOwner] = useState(portal ? '' : 'studio')
  const [agents, setAgents] = useState(agentId ?? '')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<KnowledgeSource['kind']>('text')
  const [body, setBody] = useState('')
  const [url, setUrl] = useState('')
  const [fileName, setFileName] = useState('')
  const [previous, setPrevious] = useState('')
  const [question, setQuestion] = useState('')
  const [customer, setCustomer] = useState('')
  const [brand, setBrand] = useState('')
  const [queryAgent, setQueryAgent] = useState(agentId ?? '')
  const [hits, setHits] = useState<KnowledgeHit[] | null>(null)
  const [form, setForm] = useState(false)
  const [upload, setUpload] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [search, setSearch] = useState('')
  const [attempt, setAttempt] = useState(0)
  const reload = () => { setError(''); setAttempt(n => n + 1) }
  useEffect(() => { let alive = true; listKnowledgeSources().then(result => { if (alive) { setData(result); if (result.customerId) setOwner(result.customerId) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được kiến thức.') }); return () => { alive = false } }, [attempt])
  async function perform(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await fn(); setData(await listKnowledgeSources()) } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được.') } finally { setBusy(false) }
  }
  function revision(source: KnowledgeSource) {
    // Uploaded documents get a new version by uploading the file again under the same name.
    if (source.file) { setForm(false); setScope(source.scope); setOwner(source.ownerId); setAgents(portal ? '' : source.agentIds.join(', ')); setTitle(source.title); setFile(null); setUpload(true); setNotice(`Tải lại tệp “${source.file.name}” (cùng tên) để tạo phiên bản mới.`); return }
    setPrevious(source.id); setScope(source.scope); setOwner(source.ownerId); setAgents(portal ? '' : source.agentIds.join(', ')); setTitle(source.title); setKind(source.kind); setBody(source.body); setUrl(source.url ?? ''); setFileName(source.fileName ?? ''); setUpload(false); setForm(true)
  }
  const canWrite = !!data && (data.canManage || !!data.customerId)
  const visible = data?.sources.filter(s => matchesKnowledgeSearch(s, search) && (!scopeFilter || s.scope === scopeFilter) && (!statusFilter || s.status === statusFilter) && (!agentFilter || s.agentIds.includes(agentFilter) || s.scope === 'agent' && s.ownerId === agentFilter || s.scope === 'studio' && !s.agentIds.length)) ?? []
  return <section className="grid gap-4" aria-label={portal ? 'Kiến thức thương hiệu' : 'Thư viện kiến thức'}>
    <div className="flex flex-wrap items-center gap-3"><h2 className="text-lg">{portal ? 'Kiến thức thương hiệu' : 'Kiến thức'}</h2><Btn disabled={busy} onClick={() => void perform(async () => undefined)}>Làm mới</Btn>{canWrite && <Btn kind="primary" disabled={busy} onClick={() => { setForm(false); setScope(portal ? 'customer' : 'studio'); setOwner(data?.customerId ?? 'studio'); setAgents(portal ? '' : agentId ?? ''); setTitle(''); setFile(null); setUpload(true) }}>Tải tệp lên</Btn>}{canWrite && <Btn disabled={busy} onClick={() => { setUpload(false); setPrevious(''); setScope(portal ? 'customer' : 'studio'); setOwner(data?.customerId ?? 'studio'); setAgents(portal ? '' : agentId ?? ''); setTitle(''); setBody(''); setKind('text'); setUrl(''); setFileName(''); setForm(true) }}>Thêm tài liệu</Btn>}</div>
    <p className="text-sm text-ink-3">Mỗi lần sửa tạo phiên bản chờ duyệt. Chỉ phiên bản đã được Studio duyệt mới được dùng khi trợ lý AI chạy đúng phạm vi khách và thương hiệu.</p>
    {!data && <AsyncState loading={!data && !error} error={error || undefined} loadingLabel="Đang tải kiến thức…" onRetry={reload} />}{data && error && <p role="alert" className="text-sm text-warn-ink">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {upload && <fieldset disabled={busy} className="grid gap-3 border border-line rounded-r2 p-4"><legend>Tải tệp lên</legend>
      <p className="text-sm text-ink-3">Bạn chọn tệp PDF, Word (DOCX), Excel (XLSX), TXT, MD hoặc CSV, tối đa 8 MB. Hệ thống đọc chữ trong tệp và tạo phiên bản chờ duyệt. Tải lại tệp cùng tên trong cùng phạm vi sẽ tạo phiên bản mới; nội dung không đổi thì giữ nguyên.</p>
      <label className="grid gap-1 text-sm">Tệp<input type="file" className="text-sm file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-r2 file:border file:border-line file:bg-white file:px-3 file:text-sm" accept={knowledgeFileAccept} onChange={e => { const next = e.target.files?.[0] ?? null; setError(''); if (next && next.size > KNOWLEDGE_FILE_MAX_BYTES) { setError('Tệp tối đa 8 MB.'); setFile(null); return } if (next && !/\.(pdf|docx|xlsx|txt|md|csv)$/i.test(next.name)) { setError('Chỉ nhận PDF, DOCX, XLSX, TXT, MD hoặc CSV.'); setFile(null); return } setFile(next) }} /></label>
      {file && <p className="text-xs text-ink-3 break-all">Đã chọn: {file.name} · {fileSize(file.size)}</p>}
      <label className="grid gap-1 text-sm">Tiêu đề (không bắt buộc, mặc định theo tên tệp)<input className={moduleField} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="grid gap-1 text-sm">Phạm vi<select className={moduleField} value={scope} onChange={e => { const next = e.target.value as typeof scope; setScope(next); setOwner(next === 'studio' ? 'studio' : next === 'customer' && portal ? data?.customerId ?? '' : '') }}>{knowledgeScopes.filter(s => !portal || s === 'customer' || s === 'brand').map(s => <option key={s} value={s}>{scopeLabels[s]}</option>)}</select></label>
      {scope !== 'studio' && !(portal && scope === 'customer') && <label className="grid gap-1 text-sm">ID chủ sở hữu ({scopeLabels[scope]})<input className={moduleField} value={owner} onChange={e => setOwner(e.target.value)} /></label>}
      {!portal && <label className="grid gap-1 text-sm">ID trợ lý AI đính kèm (cách nhau bằng dấu phẩy; trống = mọi trợ lý trong phạm vi)<input className={moduleField} value={agents} onChange={e => setAgents(e.target.value)} /></label>}
      <p className="text-xs text-ink-3">PDF scan (chỉ có ảnh) hoặc PDF đặt mật khẩu chưa đọc được. Bạn xuất lại PDF từ Word/Google Docs hoặc dán văn bản.</p>
      <div className="flex flex-wrap gap-2"><Btn kind="primary" disabled={!file || !owner.trim()} onClick={() => void perform(async () => { if (!file) return; const result = await importKnowledgeDocument({ scope, ownerId: owner, agentIds: portal ? [] : agents.split(',').map(s => s.trim()).filter(Boolean), title: title.trim() || undefined, fileName: file.name, dataBase64: await readBase64(file) }); setUpload(false); setFile(null); setNotice(result.message) })}>{busy ? 'Đang đọc tệp…' : 'Tải lên & đọc nội dung'}</Btn><Btn onClick={() => setUpload(false)}>Đóng</Btn></div>
    </fieldset>}
    {form && <fieldset disabled={busy} className="grid gap-3 border border-line rounded-r2 p-4"><legend>{previous ? 'Phiên bản mới' : 'Thêm tài liệu'}</legend>
      <label className="grid gap-1 text-sm">Tiêu đề<input className={moduleField} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="grid gap-1 text-sm">Phạm vi<select className={moduleField} disabled={!!previous} value={scope} onChange={e => { const next = e.target.value as typeof scope; setScope(next); setOwner(next === 'studio' ? 'studio' : next === 'customer' && portal ? data?.customerId ?? '' : '') }}>{knowledgeScopes.filter(s => !portal || s === 'customer' || s === 'brand').map(s => <option key={s} value={s}>{scopeLabels[s]}</option>)}</select></label>
      <label className="grid gap-1 text-sm">ID chủ sở hữu ({scopeLabels[scope]})<input className={moduleField} disabled={!!previous || scope === 'studio' || portal && scope === 'customer'} value={owner} onChange={e => setOwner(e.target.value)} /></label>
      {!portal && <label className="grid gap-1 text-sm">ID trợ lý AI đính kèm (cách nhau bằng dấu phẩy; trống = mọi trợ lý trong phạm vi)<input className={moduleField} value={agents} onChange={e => setAgents(e.target.value)} /></label>}
      <label className="grid gap-1 text-sm">Loại<select className={moduleField} value={kind} onChange={e => setKind(e.target.value as typeof kind)}>{sourceKinds.map(s => <option key={s} value={s}>{kindLabels[s]}</option>)}</select></label>
      {kind === 'url' ? <label className="grid gap-1 text-sm">URL HTTPS công khai<input type="url" className={moduleField} value={url} onChange={e => setUrl(e.target.value)} /></label> : <><label className="grid gap-1 text-sm">Văn bản<textarea className={moduleArea} rows={7} maxLength={100000} value={body} onChange={e => setBody(e.target.value)} /></label>{kind === 'file' && <label className="grid gap-1 text-sm">Tệp .txt/.md (tối đa 100 KB)<input type="file" accept=".txt,.md,text/plain,text/markdown" onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 100000 || !/\.(txt|md)$/i.test(file.name)) { setError('Chọn tệp .txt/.md tối đa 100 KB.'); return }; void file.text().then(text => { setFileName(file.name); setBody(text) }).catch(() => setError('Không đọc được tệp.')) }} />{fileName}</label>}</>}
      <p className="text-xs text-ink-3">PDF, Word, Excel: bạn dùng “Tải tệp lên”. URL tối đa 256 KB; văn bản tối đa 100.000 ký tự.</p>
      <div className="flex flex-wrap gap-2"><Btn kind="primary" disabled={!title.trim() || !owner.trim() || (kind === 'url' ? !url : !body.trim())} onClick={() => void perform(async () => { await saveKnowledgeSource({ scope, ownerId: owner, agentIds: portal ? [] : agents.split(',').map(s => s.trim()).filter(Boolean), kind, title, body, url: kind === 'url' ? url : undefined, fileName: kind === 'file' ? fileName : undefined, previousId: previous || undefined }); setForm(false); setNotice('Đã gửi phiên bản mới, chờ Studio duyệt.') })}>Gửi chờ duyệt</Btn><Btn onClick={() => setForm(false)}>Đóng</Btn></div>
    </fieldset>}
    <label className="grid gap-1 text-sm">Tìm theo từ khóa<input type="search" className={moduleField} placeholder="Tên tài liệu, tên tệp hoặc nội dung…" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="grid gap-3 sm:grid-cols-3"><label className="grid gap-1 text-sm">Phạm vi<select className={moduleField} value={scopeFilter} onChange={e => setScopeFilter(e.target.value)}><option value="">Tất cả</option>{knowledgeScopes.map(s => <option key={s} value={s}>{scopeLabels[s]}</option>)}</select></label><label className="grid gap-1 text-sm">ID trợ lý AI<input className={moduleField} value={agentFilter} onChange={e => setAgentFilter(e.target.value)} /></label><label className="grid gap-1 text-sm">Trạng thái<select className={moduleField} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Tất cả</option>{Object.entries(statusLabels).map(([s, label]) => <option key={s} value={s}>{label}</option>)}</select></label></div>
    {!portal && <details className="border border-line rounded-r2 p-4"><summary className="cursor-pointer text-sm font-medium min-h-8">Thử truy xuất / thử nguồn trước khi duyệt</summary><div className="grid gap-3 mt-3"><label className="grid gap-1 text-sm">Câu hỏi<input className={moduleField} maxLength={2000} value={question} onChange={e => setQuestion(e.target.value)} /></label><div className="grid gap-3 sm:grid-cols-3">{[['ID khách hàng', customer, setCustomer], ['ID thương hiệu', brand, setBrand], ['ID trợ lý AI chạy thử', queryAgent, setQueryAgent]].map(([label, value, setter]) => <label key={String(label)} className="grid gap-1 text-sm">{String(label)}<input className={moduleField} value={String(value)} onChange={e => (setter as (v: string) => void)(e.target.value)} /></label>)}</div><Btn disabled={busy || !question.trim()} onClick={() => void perform(async () => { setHits(await testKnowledgeRetrieval({ question, customerId: customer || undefined, brandId: brand || undefined, agentId: queryAgent || undefined })) })}>Thử kho đã duyệt</Btn><p className="text-xs text-ink-3">Để duyệt: nhập câu hỏi, chọn “Thử nguồn” tại tài liệu, kiểm tra đoạn trích rồi duyệt. Thử từ khóa không chứng minh chất lượng câu trả lời AI.</p></div></details>}
    {hits !== null && <div className="grid gap-2" role="status"><h3>Kết quả truy xuất ({hits.length})</h3>{!hits.length && <p>Không tìm thấy đoạn trích phù hợp.</p>}{hits.map(h => <article key={`${h.sourceId}-${h.idx}`} className="border border-line rounded-r2 p-3 text-sm"><p className="break-all">{h.title} · v{h.version} · {h.sourceId} · chunk {h.idx} · {h.score.toFixed(3)}</p><p className="whitespace-pre-wrap break-words">{h.text}</p></article>)}</div>}
    {data && !visible.length && (data.sources.length
      ? <EmptyState title="Không có tài liệu phù hợp bộ lọc." hint="Bạn thử từ khóa khác hoặc bỏ bớt bộ lọc phạm vi, trạng thái, trợ lý." />
      : <EmptyState title="Chưa có tài liệu kiến thức." hint={portal ? 'Tải tệp hoặc thêm thông tin về thương hiệu, sản phẩm và câu hỏi thường gặp. Studio duyệt xong thì trợ lý AI mới dùng khi làm việc cho bạn.' : 'Tải tệp (PDF, Word, Excel…) hoặc thêm văn bản, đường dẫn cho Studio, khách hàng hoặc từng trợ lý. Mỗi tài liệu cần được duyệt trước khi trợ lý AI dùng khi chạy.'} />)}
    <ul className="grid gap-3">{visible.map(s => <li key={s.id} className="grid gap-3 border border-line rounded-r2 p-4 text-sm"><div><h3>{s.title} · v{s.version} · {statusLabels[s.status]}</h3><p className="text-xs text-ink-3 break-all">{scopeLabels[s.scope]} · {s.ownerId} · {s.id} · {new Date(s.updatedAt).toLocaleString('vi-VN')}</p><p className="text-xs break-all">Agent: {s.agentIds.join(', ') || (s.scope === 'agent' ? s.ownerId : 'Mọi agent trong phạm vi')} · Người tạo: {s.createdBy}{s.approvedBy && ` · Người duyệt: ${s.approvedBy}`}</p>{s.file ? <p className="text-xs break-all">Tệp: {fileDetails(s.file)}</p> : s.fileName ? <p className="text-xs break-all">Tệp: {s.fileName}</p> : null}</div><details><summary className="cursor-pointer">Xem {s.chunks.length} chunk / phiên bản</summary><p className="text-xs break-all">Nhóm phiên bản: {s.rootId}{s.previousId && ` · Bản trước: ${s.previousId}`}</p>{s.chunks.map(c => <p key={c.idx} className="py-2 border-b border-line whitespace-pre-wrap break-words">#{c.idx} · ~{c.tokensApprox} token{`\n${c.text}`}</p>)}</details>{s.test && <p>Thử truy xuất v{s.test.version}: {s.test.matched ? 'Có kết quả' : 'Không có kết quả'} · {s.test.question}</p>}<div className="flex flex-wrap gap-2">{canWrite && <Btn disabled={busy} onClick={() => revision(s)}>Tạo phiên bản</Btn>}{data?.canManage && s.status === 'proposed' && <><Btn disabled={busy || !question.trim()} onClick={() => void perform(async () => { const result = await testKnowledgeSource({ id: s.id, question }); setHits(result.hits); setNotice(result.note) })}>Thử nguồn</Btn><Btn disabled={busy || !s.test?.matched} onClick={() => void perform(() => reviewKnowledgeSource({ id: s.id, status: 'approved' }))}>Duyệt</Btn><Btn disabled={busy} onClick={() => void perform(() => reviewKnowledgeSource({ id: s.id, status: 'rejected' }))}>Từ chối</Btn></>}{data?.canManage && s.status !== 'archived' && <Btn disabled={busy} onClick={() => void perform(() => reviewKnowledgeSource({ id: s.id, status: 'archived' }))}>Lưu trữ</Btn>}</div></li>)}</ul>
  </section>
}
