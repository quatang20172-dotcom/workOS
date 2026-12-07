import type { StaffRole } from './staffPermissions'

/** Navigation only; callers supply the role returned by the authenticated server. */
export function loginDestination(role: 'customer' | 'partner' | 'shop' | 'shop_owner' | 'agent' | StaffRole): '/app' | '/admin' | '/doi-tac' | '/nv' | '/agent' | '/cua-hang' {
  if (role === 'agent') return '/agent'
  if (role === 'shop_owner') return '/cua-hang'
  if (role === 'shop') return '/nv'
  if (role === 'partner') return '/doi-tac'
  return role === 'customer' ? '/app' : '/admin'
}

/** Preserve the gated hash (a Studio link for staff, a workspace link for customers) after sign-in; anything else goes to the role's home. */
export function staffReturnDestination(role: Parameters<typeof loginDestination>[0], hash: string): string {
  const fallback = loginDestination(role)
  if (fallback !== '/admin' && fallback !== '/app') return fallback
  const path = hash.replace(/^#/, '')
  const portal = fallback.slice(1)
  return new RegExp(`^/${portal}(?:/|$)`).test(path) && !new RegExp(`^/${portal}/dang-nhap(?:[/?]|$)`).test(path) && !/[\\\r\n]/.test(path) ? path : fallback
}
