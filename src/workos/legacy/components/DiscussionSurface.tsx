import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Native modal dialog provides inert background and keyboard focus containment. */
export function DiscussionSurface({ children, onVisibilityChange, revealKey }: { children: ReactNode; onVisibilityChange?: (visible: boolean) => void; revealKey?: number | null }) {
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 767px)').matches)
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const start = useRef<number | null>(null)
  const historyOwned = useRef(false)
  const marker = useRef(`proof-sheet-${Math.random().toString(36).slice(2)}`)
  useEffect(() => {
    if (!window.matchMedia) return
    const query = window.matchMedia('(max-width: 767px)')
    const update = () => { setMobile(query.matches); if (!query.matches) setOpen(false) }
    update(); query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!mobile || !open) return
    const element = dialog.current
    element?.showModal()
    history.pushState({ ...history.state, proofSheet: marker.current }, '')
    historyOwned.current = true
    const back = () => { historyOwned.current = false; setOpen(false) }
    window.addEventListener('popstate', back)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('popstate', back)
      element?.close(); document.body.style.overflow = previous
      if (historyOwned.current && history.state?.proofSheet === marker.current) history.back()
      historyOwned.current = false
      trigger.current?.focus()
    }
  }, [mobile, open])
  useEffect(() => { if (mobile && revealKey != null) setOpen(true) }, [mobile, revealKey])
  useEffect(() => { onVisibilityChange?.(!mobile || open) }, [mobile, open, onVisibilityChange])
  if (!mobile) return <>{children}</>
  return <>
    <button ref={trigger} type="button" className="min-h-11 w-full border border-line rounded-r hover:bg-soft focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setOpen(true)}>Mở Trao đổi</button>
    <dialog ref={dialog} aria-label="Trao đổi trên bản nháp" onCancel={e => { e.preventDefault(); setOpen(false) }} onClick={e => { if (e.target === e.currentTarget) setOpen(false) }} className={`fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[95dvh] rounded-t-2xl bg-white p-0 backdrop:bg-black/40 ${expanded ? 'h-[95dvh]' : 'h-[70dvh]'}`}>
      <div className="flex h-full min-h-0 flex-col overscroll-contain pb-[env(safe-area-inset-bottom)]">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line p-2">
          <button type="button" aria-label="Thay đổi chiều cao trao đổi" className="min-h-11 min-w-11 px-3 touch-none" onPointerDown={e => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerCancel={() => { start.current = null }} onPointerUp={e => { if (start.current !== null && Math.abs(e.clientY - start.current) > 24) setExpanded(e.clientY < start.current); start.current = null }} onClick={() => setExpanded(v => !v)}><span className="block h-1 w-8 rounded bg-ink-3" /></button>
          <button type="button" className="min-h-11 px-3 hover:bg-soft" onClick={() => setExpanded(v => !v)}>{expanded ? 'Thu gọn' : 'Mở rộng'}</button>
          <button type="button" className="min-h-11 px-3 hover:bg-soft" onClick={() => setOpen(false)}>Đóng trao đổi</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain">{children}</div>
      </div>
    </dialog>
  </>
}
