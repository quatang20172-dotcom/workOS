import { useEffect, useRef, useState } from 'react'

/** Keep review drafts in the current tab; never persist an application snapshot. */
export function readReviewDraft<T>(key: string): T | undefined {
  try { const raw = sessionStorage.getItem(key); return raw ? JSON.parse(raw) as T : undefined } catch { return undefined }
}
export function useReviewDraft<T>(key: string, value: T) {
  const [status, setStatus] = useState<'saving' | 'saved' | 'error'>('saving')
  const completed = useRef(false)
  const latest = useRef(value)
  latest.current = value
  useEffect(() => {
    if (completed.current) return
    setStatus('saving')
    const save = () => {
      if (completed.current) return
      try { sessionStorage.setItem(key, JSON.stringify(value)); setStatus('saved') } catch { setStatus('error') }
    }
    const timer = window.setTimeout(save, 500)
    window.addEventListener('pagehide', save)
    return () => { window.clearTimeout(timer); window.removeEventListener('pagehide', save) }
  }, [key, value])
  useEffect(() => () => { if (!completed.current) { try { sessionStorage.setItem(key, JSON.stringify(latest.current)) } catch { /* Keep the current in-memory draft when storage is unavailable. */ } } }, [key])
  const clear = () => { completed.current = true; try { sessionStorage.removeItem(key) } catch { /* A successful server decision remains authoritative. */ } }
  return { status, clear }
}
