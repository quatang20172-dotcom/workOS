import { getBackendAdmin } from './local-backend.server'
import { APIError } from './payload-lite'

/** Caller must authorize before using these service-only transactional operations. */
export async function compareDocument<T extends { id: string }>(collection: string, expected: T, next: T) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_compare_document', {
    p_collection: collection, p_id: expected.id,
    p_expected: JSON.parse(JSON.stringify(expected)), p_next: JSON.parse(JSON.stringify(next)),
  })
  if (error) throw new APIError('Không lưu được thay đổi; vui lòng thử lại.', 500)
  if (!data) throw new APIError('Dữ liệu vừa được thay đổi. Tải lại trước khi tiếp tục.', 409)
}
export async function atomicFinalCredit(customer: string, order: string) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_pay_final_credit', { p_customer: customer, p_order: order })
  if (error) return { ok: false as const, error: error.message }
  return data as { ok: true; paymentId: string }
}
export async function atomicDepositCredit(customer: string, order: string) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_pay_deposit_credit', { p_customer: customer, p_order: order })
  if (error) return { ok: false as const, error: error.message }
  return data as { ok: true; paymentId: string }
}
export async function claimPublicChat(shop: string, conversation: string) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_claim_public_chat', { p_shop: shop, p_conversation: conversation })
  if (error || !data) throw new APIError('Shop đã chạm giới hạn hoặc đang xử lý tin nhắn khác; vui lòng thử lại sau.', 429)
}