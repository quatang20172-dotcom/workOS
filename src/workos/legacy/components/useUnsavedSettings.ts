import { useEffect } from 'react'
export function useUnsavedSettings(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    let currentHash = window.location.hash
    let permittedHash = ''
    const confirm = () => window.confirm('Bạn có thay đổi chưa lưu. Rời trang và bỏ thay đổi?')
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a') : null
      if (!target?.getAttribute('href') || target.href === window.location.href) return
      if (!confirm()) { event.preventDefault(); event.stopPropagation() }
      else permittedHash = target.hash
    }
    const hash = (event: HashChangeEvent) => {
      if (window.location.hash === currentHash) return
      if (permittedHash === window.location.hash || confirm()) { currentHash = window.location.hash; permittedHash = ''; return }
      event.stopImmediatePropagation()
      window.history.replaceState(null, '', currentHash)
    }
    window.addEventListener('beforeunload', unload)
    window.addEventListener('hashchange', hash, true)
    document.addEventListener('click', click, true)
    return () => { window.removeEventListener('beforeunload', unload); window.removeEventListener('hashchange', hash, true); document.removeEventListener('click', click, true) }
  }, [dirty])
}
