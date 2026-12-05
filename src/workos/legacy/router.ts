import { useEffect, useState } from 'react'
import { resolveAlias, routeHash } from './nav'

/** Hash router: "#/app/don-hang/AIS-2610-014/ban-nhap" → ["app","don-hang","AIS-2610-014","ban-nhap"] */
const parse = () => {
  const parts = location.hash.split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const canonical = resolveAlias(parts)
  if (canonical) location.replace(routeHash(canonical))
  return canonical ?? parts
}

export function useRoute() {
  const [parts, setParts] = useState(parse)
  useEffect(() => {
    const on = () => { setParts(parse()); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return parts
}

export const navigate = (path: string) => { location.hash = path.startsWith('#') ? path : '#' + path }
