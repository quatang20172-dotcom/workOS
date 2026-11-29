import { APIError } from '@/workos/server/payload-lite'
import type { User } from '@/workos/server/types'
import { getPayloadClient } from '@/workos/lib/payload'

type PayloadClient = Awaited<ReturnType<typeof getPayloadClient>>

const relationID = (value: unknown) => String(typeof value === 'object' && value && 'id' in value ? (value as { id: string | number }).id : value ?? '')

export async function fulfillDigitalPurchase(
  payload: PayloadClient,
  user: User | undefined,
  purchaseID: string | number,
  paymentID: string | number,
  overrideAccess = !user,
) {
  const purchase = await payload.findByID({
    collection: 'digital-purchases' as never,
    id: purchaseID,
    depth: 0,
    user,
    overrideAccess,
  }) as unknown as { id: string | number; status: string; product: unknown }
  if (purchase.status === 'fulfilled') return
  if (purchase.status !== 'pending') throw new APIError('Đơn tài nguyên không thể hoàn tất.', 400)

  const product = await payload.findByID({
    collection: 'digital-products' as never,
    id: relationID(purchase.product),
    depth: 0,
    user,
    overrideAccess,
  }) as unknown as { id: string | number; type: 'file' | 'coupon' | 'deal'; name: string }

  let deliveredCode: string | undefined
  if (product.type === 'coupon') {
    const available = await payload.find({
      collection: 'coupon-codes' as never,
      where: {
        and: [
          { product: { equals: product.id } },
          { status: { equals: 'available' } },
          { or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: new Date().toISOString() } }] },
        ],
      },
      sort: 'createdAt',
      limit: 1,
      depth: 0,
      context: { trustedResourceFulfillment: true },
      user,
      overrideAccess,
    })
    const coupon = available.docs[0] as unknown as { id: string | number; code: string } | undefined
    if (!coupon) throw new APIError(`Kho mã cho “${product.name}” đã hết.`, 409)
    deliveredCode = coupon.code
    await payload.update({
      collection: 'coupon-codes' as never,
      id: coupon.id,
      data: { status: 'assigned', purchase: purchase.id } as never,
      context: { trustedResourceFulfillment: true },
      depth: 0,
      user,
      overrideAccess,
    })
  }

  await payload.update({
    collection: 'digital-purchases' as never,
    id: purchase.id,
    data: {
      payment: paymentID,
      status: 'fulfilled',
      fulfilledAt: new Date().toISOString(),
      ...(deliveredCode ? { deliveredCode } : {}),
    } as never,
    context: { trustedResourceFulfillment: true },
    depth: 0,
    user,
    overrideAccess,
  })
}
