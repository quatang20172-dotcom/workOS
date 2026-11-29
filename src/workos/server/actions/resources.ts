

import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getManagedDigitalProducts, type StorefrontProduct } from '@/workos/lib/digital-products'
import { fulfillDigitalPurchase } from '@/workos/lib/resource-commerce'
import { getPayloadClient } from '@/workos/lib/payload'

type ResourceResult =
  | { ok: true; paymentId?: string; fulfilled?: boolean }
  | { ok: false; error: string }

export type LibraryItem = {
  purchaseId: string
  code: string
  status: 'pending' | 'fulfilled' | 'canceled' | 'refunded'
  purchasedAt: string
  product: Pick<StorefrontProduct, 'slug' | 'name' | 'summary' | 'type' | 'cover'>
  deliveredCode?: string
  redemptionUrl?: string
  redemptionInstructions?: string
  downloadUrl?: string
}

export type ResourceRecommendation = {
  slug: string
  name: string
  summary: string
  price: number
  compareAtPrice?: number
  serviceNames: string[]
  discountLabel: string
  durationDays: number
  terms?: string
}

const customer = async () => {
  const user = await appAuth.currentUser() as User | null
  return user?.collection === 'users' && user.role === 'customer' && user.active !== false ? user : null
}

const relationID = (value: unknown) => String(typeof value === 'object' && value && 'id' in value ? (value as { id: string | number }).id : value ?? '')

export async function getResourceStorefront(): Promise<StorefrontProduct[]> {
  return getManagedDigitalProducts()
}

const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')

export async function recommendResourcesForChat(message: string): Promise<ResourceRecommendation[]> {
  const user = await customer()
  const query = normalize(message.trim().slice(0, 1000))
  if (!user || !/(coupon|ma giam|giam gia|uu dai|khuyen mai|deal|1 thang|mot thang)/.test(query)) return []
  const payload = await getPayloadClient()
  const products = await payload.find({
    collection: 'digital-products' as never,
    where: { and: [{ active: { equals: true } }, { type: { equals: 'coupon' } }] },
    limit: 50,
    depth: 1,
    user,
    overrideAccess: false,
  })
  const candidates = await Promise.all(products.docs.map(async (row) => {
    const product = row as unknown as {
      id: string | number; slug: string; name: string; summary: string; description: string
      price: number; compareAtPrice?: number | null; discountType?: 'percent' | 'fixed' | null
      discountValue?: number | null; durationDays?: number | null; couponTerms?: string | null
      appliesToServices?: ({ name?: string; shortName?: string; code?: string } | string | number)[] | null
    }
    const stock = await payload.find({
      collection: 'coupon-codes' as never,
      where: {
        and: [
          { product: { equals: product.id } },
          { status: { equals: 'available' } },
          { or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: new Date().toISOString() } }] },
        ],
      },
      limit: 1,
      depth: 0,
      context: { trustedResourceFulfillment: true },
      user,
      overrideAccess: false,
    })
    if (!stock.docs[0] || !product.discountType || !product.discountValue || !product.durationDays) return null
    const serviceNames = (product.appliesToServices ?? []).flatMap((service) =>
      typeof service === 'object' && service ? [service.name || service.shortName || service.code || 'Dịch vụ AI Studio'] : [],
    )
    const haystack = normalize([product.name, product.summary, product.description, ...serviceNames].join(' '))
    const words = query.split(/[^a-z0-9]+/).filter((word) => word.length > 2)
    const score = words.reduce((total, word) => total + (haystack.includes(word) ? 1 : 0), 0)
    const discountLabel = product.discountType === 'percent'
      ? `Giảm ${product.discountValue}%`
      : `Giảm ${product.discountValue.toLocaleString('vi-VN')}đ`
    return {
      score,
      item: {
        slug: product.slug,
        name: product.name,
        summary: product.summary,
        price: product.price,
        compareAtPrice: product.compareAtPrice ?? undefined,
        serviceNames,
        discountLabel,
        durationDays: product.durationDays,
        terms: product.couponTerms ?? undefined,
      } satisfies ResourceRecommendation,
    }
  }))
  return candidates
    .filter((candidate): candidate is NonNullable<typeof candidate> => Boolean(candidate))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ item }) => item)
}

export async function getMyResourceLibrary(): Promise<{ ok: true; items: LibraryItem[] } | { ok: false; error: string }> {
  const user = await customer()
  if (!user) return { ok: false, error: 'Vui lòng đăng nhập để xem kho của bạn.' }
  const payload = await getPayloadClient()
  const purchases = await payload.find({
    collection: 'digital-purchases' as never,
    limit: 100,
    sort: '-createdAt',
    depth: 0,
    user,
    overrideAccess: false,
  })
  const items = await Promise.all(purchases.docs.map(async (row) => {
    const purchase = row as unknown as {
      id: string | number; code: string; status: LibraryItem['status']; product: unknown
      deliveredCode?: string | null; createdAt: string
    }
    const product = await payload.findByID({
      collection: 'digital-products' as never,
      id: relationID(purchase.product),
      depth: 1,
      user,
      overrideAccess: false,
    }) as unknown as {
      slug: string; name: string; summary: string; type: StorefrontProduct['type']
      redemptionUrl?: string | null; redemptionInstructions?: string | null; deliveryFile?: unknown
      cover?: { url?: string | null; alt?: string | null; width?: number | null; height?: number | null } | null
    }
    const cover = product.cover && typeof product.cover === 'object' && product.cover.url ? {
      url: product.cover.url,
      alt: product.cover.alt || product.name,
      width: product.cover.width || 1200,
      height: product.cover.height || 800,
    } : undefined
    return {
      purchaseId: String(purchase.id),
      code: purchase.code,
      status: purchase.status,
      purchasedAt: purchase.createdAt,
      product: { slug: product.slug, name: product.name, summary: product.summary, type: product.type, cover },
      deliveredCode: purchase.status === 'fulfilled' ? purchase.deliveredCode ?? undefined : undefined,
      redemptionUrl: purchase.status === 'fulfilled' ? product.redemptionUrl ?? undefined : undefined,
      redemptionInstructions: purchase.status === 'fulfilled' ? product.redemptionInstructions ?? undefined : undefined,
      downloadUrl: purchase.status === 'fulfilled' && product.type === 'file' ? 'authorized-download' : undefined,
    } satisfies LibraryItem
  }))
  return { ok: true, items }
}

export async function createResourcePurchase(slug: string, useCredit = false): Promise<ResourceResult> {
  const user = await customer()
  if (!user) return { ok: false, error: 'Vui lòng đăng nhập để mua tài nguyên.' }
  const cleanSlug = slug.trim().slice(0, 160)
  if (!cleanSlug) return { ok: false, error: 'Sản phẩm không hợp lệ.' }
  const payload = await getPayloadClient()
  const products = await payload.find({
    collection: 'digital-products' as never,
    where: { and: [{ slug: { equals: cleanSlug } }, { active: { equals: true } }] },
    limit: 1,
    depth: 0,
    user,
    overrideAccess: false,
  })
  const product = products.docs[0] as unknown as { id: string | number; price: number; name: string; type: 'file' | 'coupon' | 'deal' } | undefined
  if (!product) return { ok: false, error: 'Sản phẩm không còn mở bán.' }
  if (product.type === 'coupon') {
    const stock = await payload.find({
      collection: 'coupon-codes' as never,
      where: {
        and: [
          { product: { equals: product.id } },
          { status: { equals: 'available' } },
          { or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: new Date().toISOString() } }] },
        ],
      },
      limit: 1,
      depth: 0,
      context: { trustedResourceFulfillment: true },
      user,
      overrideAccess: false,
    })
    if (!stock.docs[0]) return { ok: false, error: 'Coupon này đang tạm hết mã.' }
  }

  const existing = await payload.find({
    collection: 'digital-purchases' as never,
    where: { and: [{ customer: { equals: user.id } }, { product: { equals: product.id } }, { status: { in: ['pending', 'fulfilled'] } }] },
    limit: 1,
    depth: 1,
    user,
    overrideAccess: false,
  })
  const current = existing.docs[0] as unknown as { status: string; payment?: { id?: string | number; status?: string } | string | number | null } | undefined
  if (current?.status === 'fulfilled') return { ok: true, fulfilled: true }
  if (current?.payment) return { ok: true, paymentId: relationID(current.payment) }

  const purchase = await payload.create({
    collection: 'digital-purchases' as never,
    data: { code: 'pending', customer: user.id, product: product.id, amount: product.price, status: 'pending', downloadCount: 0 } as never,
    context: { trustedResourcePurchase: true },
    depth: 0,
    user,
    overrideAccess: false,
  }) as unknown as { id: string | number; amount: number }

  const payment = await payload.create({
    collection: 'payments',
    data: {
      reference: 'pending',
      customer: user.id,
      resourcePurchase: purchase.id,
      kind: 'resource',
      method: useCredit ? 'credit' : 'qr',
      amount: purchase.amount,
      status: 'pending',
      expiresAt: new Date().toISOString(),
    } as never,
    context: { trustedResourceIntent: true, ...(useCredit ? { trustedResourceCredit: true } : {}) },
    depth: 0,
    user,
    overrideAccess: false,
  })
  await payload.update({
    collection: 'digital-purchases' as never,
    id: purchase.id,
    data: { payment: payment.id } as never,
    context: { trustedResourceFulfillment: true },
    depth: 0,
    user,
    overrideAccess: false,
  })

  if (useCredit) {
    // Balance check and deduction run in one locked database step so two tabs cannot spend the same credit.
    const supabaseAdmin = await (await import('../local-backend.server')).getBackendAdmin()
    const spent = await supabaseAdmin.rpc('workos_spend_resource_credit', { p_customer: String(user.id), p_purchase: String(purchase.id), p_payment: String(payment.id), p_amount: purchase.amount, p_text: `Mua tài nguyên ${product.name}` })
    if (spent.error) {
      await payload.update({ collection: 'payments', id: payment.id, data: { status: 'failed' } as never, context: { trustedResourceIntent: true }, depth: 0, overrideAccess: true }).catch(() => undefined)
      await payload.update({ collection: 'digital-purchases' as never, id: purchase.id, data: { status: 'canceled' } as never, context: { trustedResourceFulfillment: true }, depth: 0, overrideAccess: true }).catch(() => undefined)
      return { ok: false, error: spent.error.message.includes('Số dư') ? 'Số dư credit không đủ.' : 'Không trừ được credit, vui lòng thử lại.' }
    }
    await fulfillDigitalPurchase(payload, user, purchase.id, payment.id)
    return { ok: true, fulfilled: true }
  }
  return { ok: true, paymentId: String(payment.id) }
}

export async function trackResourceDownload(purchaseId: string): Promise<{ ok: boolean; url?: string }> {
  const user = await customer()
  if (!user) return { ok: false }
  const payload = await getPayloadClient()
  const p = await payload.findByID({ collection: 'digital-purchases' as never, id: purchaseId, depth: 0, user, overrideAccess: false }).catch(() => null) as { status?: string; downloadCount?: number; product?: unknown } | null
  if (!p || p.status !== 'fulfilled') return { ok: false }
  const product = await payload.findByID({ collection: 'digital-products', id: relationID(p.product), depth: 0, overrideAccess: true })
  if (product.type !== 'file' || !product.deliveryFile) return { ok: false }
  const asset = await payload.findByID({ collection: 'digital-assets', id: relationID(product.deliveryFile), depth: 0, overrideAccess: true })
  if (!asset.storagePath) return { ok: false }
  const url = await payload.signedUrl(asset.storagePath, 300, asset.filename)
  await payload.update({ collection: 'digital-purchases' as never, id: purchaseId, data: { downloadCount: (p.downloadCount ?? 0) + 1 } as never, context: { trustedResourceFulfillment: true }, overrideAccess: true })
  return { ok: true, url }
}
