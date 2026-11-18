import type { StaffRole } from './staffPermissions'

/** Navigation only; callers supply the role returned by the authenticated server. */
export function loginDestination(role: 'customer' | 'partner' | 'shop' | 'shop_owner' | 'agent' | StaffRole): '/app' | '/admin' | '/doi-tac' | '/nv' | '/agent' | '/cua-hang' {
  if (role === 'agent') return '/agent'
  if (role === 'shop_owner') return '/cua-hang'
  if (role === 'shop') return '/nv'
  if (role === 'partner') return '/doi-tac'
  return role === 'customer' ? '/app' : '/admin'
}