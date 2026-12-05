import type { StaffRole } from './staffPermissions'

/** Navigation only; callers supply the role returned by the authenticated server. */
export function loginDestination(role: 'customer' | 'partner' | 'shop' | 'shop_owner' | 'agent' | StaffRole): '/app' | '/admin' | '/doi-tac' | '/nv' | '/agent' | '/cua-hang' {
  if (role === 'agent') return '/agent'
  if (role === 'shop_owner') return '/cua-hang'
  if (role === 'shop') return '/nv'
  if (role === 'partner') return '/doi-tac'
  return role === 'customer' ? '/app' : '/admin'
}

/** Preserve a gated Studio hash only for an authenticated staff role. */
export function staffReturnDestination(role: Parameters<typeof loginDestination>[0], hash: string): string {
  const fallback = loginDestination(role)
  if (fallback !== '/admin') return fallback
  const path = hash.replace(/^#/, '')
  return /^\/admin(?:\/|$)/.test(path) && !/^\/admin\/dang-nhap(?:[/?]|$)/.test(path) && !/[\\\r\n]/.test(path) ? path : fallback
}
