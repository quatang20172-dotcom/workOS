import { useCallback, useEffect, useState } from 'react'
import { getModules, type ModuleSnapshot } from '@/workos/actions/modules'
import { Btn, Icon, Skeleton } from '../ui'

export const moduleField = 'w-full min-w-0 min-h-11 px-3 border border-line rounded-r bg-background text-foreground text-[13px] outline-none focus:border-accent'
export const moduleArea = 'w-full min-w-0 p-3 border border-line rounded-r bg-background text-foreground text-[13px] outline-none focus:border-accent'
export function useModules() {
  const [data, setData] = useState<ModuleSnapshot | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reload = useCallback(async () => { try { const result = await getModules(); setData(result); setError(''); return result } catch (e) { setError('Không cập nhật được dữ liệu. Tải lại trước khi thao tác.'); throw e } }, [])
  useEffect(() => { let active = true; const load = () => getModules().then(r => { if (active) { setData(r); setError('') } }).catch(() => { if (active) setError('Không tải được dữ liệu. Vui lòng làm mới; thông tin đang hiển thị có thể đã cũ.') }); void load(); const timer = setInterval(load, 10000); return () => { active = false; clearInterval(timer) } }, [])
  const perform = async <T,>(action: () => Promise<T>, onSuccess?: (result: T) => void) => {
    if (busy || error === 'Không cập nhật được dữ liệu. Tải lại trước khi thao tác.') return
    setBusy(true); setError('')
    try { const result = await action(); await reload(); onSuccess?.(result); return result }
    catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được thay đổi.') }
    finally { setBusy(false) }
  }
  return { data, error, busy, perform, reload }
}
export function ModuleState({ error, busy, loading }: { error: string; busy: boolean; loading: boolean }) {
  return <>{error && <p role="alert" className="text-[13px] text-warn bg-warn/10 p-3 rounded-r">{error}</p>}{busy ? <p role="status" className="text-xs text-ink-3">Đang xử lý…</p> : loading && !error ? <Skeleton /> : null}</>
}
export function RefreshModules({ reload }: { reload: () => Promise<unknown> }) { return <Btn title="Làm mới" aria-label="Làm mới" onClick={() => void reload().catch(() => undefined)}><Icon name="pulse" />Làm mới</Btn> }