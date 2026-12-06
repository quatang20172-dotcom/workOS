import { useEffect, useState } from 'react'

/** Shrink the chat layout with the visual viewport rather than covering messages. */
export function useChatViewport() {
  const [height, setHeight] = useState<number>()
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => setHeight(window.innerWidth < 768 ? Math.max(120, viewport.height - 116) : undefined)
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => { viewport.removeEventListener('resize', update); viewport.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [])
  return height === undefined ? undefined : { height }
}
