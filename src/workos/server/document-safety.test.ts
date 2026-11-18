import { beforeEach, expect, it, vi } from 'vitest'
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc } }))
import { atomicFinalCredit, compareDocument, claimPublicChat } from './document-safety.server'

beforeEach(() => rpc.mockReset())
it('delegates final credit to a single atomic operation scoped to customer and order', async () => {
  rpc.mockResolvedValue({ data: { ok: true, paymentId: 'credit-final-order-1' }, error: null })
  expect(await atomicFinalCredit('customer-1', 'order-1')).toEqual({ ok: true, paymentId: 'credit-final-order-1' })
  expect(rpc).toHaveBeenCalledExactlyOnceWith('workos_pay_final_credit', { p_customer: 'customer-1', p_order: 'order-1' })
})
it('rejects concurrent partner changes instead of overwriting a newer delivery', async () => {
  rpc.mockResolvedValue({ data: false, error: null })
  await expect(compareDocument('partner-offers', { id: 'offer-1', version: 1 }, { id: 'offer-1', version: 2 })).rejects.toThrow()
})
it('fails closed when public shop allowance cannot be claimed', async () => {
  rpc.mockResolvedValue({ data: false, error: null })
  await expect(claimPublicChat('shop-1', 'chat-1')).rejects.toThrow()
})