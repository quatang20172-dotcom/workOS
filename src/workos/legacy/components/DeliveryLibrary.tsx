import { useEffect, useState } from 'react'
import { listDeliveryLibrary } from '@/workos/actions/postCompletion'
import { getOrderAssetUrl } from '@/workos/actions/delivery'
import { Btn } from '../ui'

export default function DeliveryLibrary() {
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof listDeliveryLibrary>> | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    let alive = true
    setError('')
    listDeliveryLibrary().then(rows => { if (alive) setEntries(rows) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được thư viện.') })
    return () => { alive = false }
  }, [revision])
  return <section className="border border-line rounded-r2 p-4 grid gap-3" aria-label="Thư viện tệp bàn giao">
    <h2 className="text-sm">Thư viện tệp bàn giao</h2>
    <Btn disabled={!!busy} onClick={() => setRevision(v => v + 1)}>Làm mới</Btn>
    {error && <p role="alert" className="text-sm text-warn">{error} <Btn onClick={() => setRevision(v => v + 1)}>Thử lại</Btn></p>}
    {!entries && !error && <p role="status">Đang tải tệp…</p>}
    {entries?.length === 0 && <p className="text-sm">Chưa có tệp cuối đã duyệt và thanh toán đủ.</p>}
    {[...new Set(entries?.map(e => e.brandKey) ?? [])].map(brandKey => <section key={brandKey} className="grid gap-2">
      <h3 className="text-sm">{entries?.find(e => e.brandKey === brandKey)?.brand}</h3>
      <ul className="grid gap-2">{entries?.filter(e => e.brandKey === brandKey).map(e => <li key={e.id} className="flex flex-wrap gap-2 items-center text-sm border-t border-line py-2">
        <span className="flex-1 break-words min-w-0">{e.label} · {e.filename} · {e.code} · v{e.version}</span>
        <Btn disabled={!!busy} onClick={async () => {
          setBusy(e.id); setError('')
          try { const { url } = await getOrderAssetUrl({ code: e.code, asset: e.id }); const link = document.createElement('a'); link.href = url; link.download = e.filename; link.rel = 'noopener'; link.click() }
          catch (err) { setError(err instanceof Error ? err.message : 'Không tải được tệp.') }
          finally { setBusy('') }
        }}>{busy === e.id ? 'Đang mở…' : 'Tải về'}</Btn>
      </li>)}</ul>
    </section>)}
  </section>
}
