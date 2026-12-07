import { useEffect, useState } from 'react'
import { resolveAlias, routeHash } from './nav'

/** Hash router: "#/app/don-hang/AIS-2610-014/ban-nhap" → ["app","don-hang","AIS-2610-014","ban-nhap"] */
const parse = () => {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  const packageCode = new URLSearchParams(query).get('goi')
  if (parts.length === 2 && parts[0] === 'app' && parts[1] === 'dat-viec' && packageCode) parts.push(packageCode)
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

/** Query value from the hash route ("#/admin/viec/bang-viec?loc=late" → hashParam('loc') = 'late'), used by dashboard links into filtered lists. */
export const hashParam = (name: string) => typeof window === 'undefined' ? null : new URLSearchParams(window.location.hash.split('?')[1] || '').get(name)
