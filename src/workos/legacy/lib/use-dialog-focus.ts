import { useEffect, useRef } from 'react'

const dialogs: HTMLElement[] = []
const selector = 'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]'

/** Keep keyboard and programmatic focus in the topmost dialog, then restore its opener. */
export function useDialogFocus(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogs.push(dialog)
    const top = () => dialogs.at(-1) === dialog
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(selector)).filter(el =>
      el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
      getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden')
    const focusFirst = () => (controls()[0] ?? dialog).focus()
    const keydown = (event: KeyboardEvent) => {
      if (!top()) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        close.current()
      }
      if (event.key === 'Tab') {
        const items = controls()
        const index = items.indexOf(document.activeElement as HTMLElement)
        if (!items.length || index < 0 || event.shiftKey && index === 0 || !event.shiftKey && index === items.length - 1) {
          event.preventDefault()
          ;(event.shiftKey ? items.at(-1) ?? dialog : items[0] ?? dialog).focus()
        }
      }
    }
    const focusin = (event: FocusEvent) => {
      if (top() && !dialog.contains(event.target as Node)) focusFirst()
    }
    document.addEventListener('keydown', keydown, true)
    document.addEventListener('focusin', focusin)
    focusFirst()
    return () => {
      document.removeEventListener('keydown', keydown, true)
      document.removeEventListener('focusin', focusin)
      dialogs.splice(dialogs.indexOf(dialog), 1)
      document.body.style.overflow = overflow
      if (opener?.isConnected) opener.focus()
    }
  }, [])
  return ref
}
