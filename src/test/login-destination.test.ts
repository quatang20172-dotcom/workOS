import { describe, expect, it } from 'vitest'
import { loginDestination } from '@/workos/lib/login-destination'

describe('Verified login destination', () => {
  it('takes operators to the agent portal', () => expect(loginDestination('agent')).toBe('/agent'))
  it('takes invited shop staff to their own portal', () => expect(loginDestination('shop')).toBe('/nv'))
  it('takes shop owners to own invoices', () => expect(loginDestination('shop_owner')).toBe('/cua-hang'))
  it('takes an admin to Studio, even from the customer sign-in page', () => {
    expect(loginDestination('admin')).toBe('/admin')
  })
  it('keeps customers in their own portal', () => {
    expect(loginDestination('customer')).toBe('/app')
  })
  it('takes invited partners to their isolated portal', () => expect(loginDestination('partner')).toBe('/doi-tac'))
})