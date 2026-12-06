import { useEffect, useRef, useState } from 'react'
import type { ReviewAttachment } from '@/workos/lib/review-attachment'

export function ReplyAttachment({ attachment, load }: { attachment: ReviewAttachment; load: () => Promise<{ url: string; size?: number }> }) {
  const [media, setMedia] = useState<{ url: string; size?: number } | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const loader = useRef(load)
  loader.current = load
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const image = attachment.mimeType.startsWith('image/')
  useEffect(() => {
    let alive = true
    setMedia(null); setError(false)
    void loader.current().then(value => { if (alive) setMedia(value) }).catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [attachment.id, retry])
  const close = () => { dialog.current?.close(); trigger.current?.focus() }
  return <div className="min-w-0 grid gap-2">
    <span className="text-xs [overflow-wrap:anywhere]">{!image && <span aria-hidden="true">▤ PDF · </span>}{attachment.name}{(media?.size ?? attachment.size) !== undefined ? ` · ${Math.ceil((media?.size ?? attachment.size ?? 0) / 1024)} KB` : ''}</span>
    {error ? <div role="alert">Không tải được tệp. <button type="button" className="min-h-11 border border-line rounded-r px-3" onClick={() => setRetry(n => n + 1)}>Thử lại tệp</button></div> : !media ? <span role="status" className="text-xs">Đang tải tệp…</span> : image ? <>
      <button ref={trigger} type="button" aria-label={`Phóng to ${attachment.name}`} className="min-h-11 w-fit focus-visible:ring-2 focus-visible:ring-accent" onClick={() => dialog.current?.showModal()}><img src={media.url} alt={attachment.name} loading="lazy" className="max-h-48 max-w-full object-contain rounded-r" onError={() => setError(true)} /></button>
      <dialog ref={dialog} aria-label={`Ảnh đính kèm: ${attachment.name}`} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) close() }} className="fixed inset-0 m-auto max-w-[95vw] max-h-[95dvh] bg-white p-3 rounded-r2 backdrop:bg-black/70">
        <button type="button" autoFocus className="min-h-11 min-w-11 border border-line rounded-r px-3 mb-2" onClick={close}>Đóng ảnh</button>
        <img src={media.url} alt={attachment.name} className="max-h-[80dvh] max-w-full object-contain" />
      </dialog>
    </> : <a href={media.url} target="_blank" rel="noreferrer" className="min-h-11 inline-flex items-center text-accent underline">Mở PDF: {attachment.name}</a>}
    {media && !error && <button type="button" className="min-h-11 text-xs underline w-fit" onClick={() => setRetry(n => n + 1)}>Làm mới link tệp</button>}
  </div>
}
