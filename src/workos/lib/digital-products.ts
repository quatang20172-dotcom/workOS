import { getPayloadClient } from '@/workos/lib/payload'

export type StorefrontProduct = {
  id: string
  slug: string
  name: string
  summary: string
  description: string
  type: 'file' | 'coupon' | 'deal'
  price: number
  compareAtPrice?: number
  featured: boolean
  partnerName?: string
  validUntil?: string
  tags: string[]
  cover?: { url: string; alt: string; width: number; height: number }
}

const relation = <T>(value: unknown) => typeof value === 'object' && value ? value as T : undefined

export const getManagedDigitalProducts = (
  async (): Promise<StorefrontProduct[]> => {
    const payload = await getPayloadClient()
    const result = await payload.find({
      collection: 'digital-products' as never,
      where: { active: { equals: true } },
      sort: '-featured,price',
      limit: 100,
      depth: 1,
      overrideAccess: false,
    })
    return result.docs.map((row) => {
      const product = row as unknown as {
        id: string | number; slug: string; name: string; summary: string; description: string
        type: StorefrontProduct['type']; price: number; compareAtPrice?: number | null
        featured?: boolean; partnerName?: string | null; validUntil?: string | null
        tags?: { label: string }[] | null
        cover?: { url?: string | null; alt?: string | null; width?: number | null; height?: number | null } | string | number | null
      }
      const cover = relation<{ url?: string | null; alt?: string | null; width?: number | null; height?: number | null }>(product.cover)
      return {
        id: String(product.id),
        slug: product.slug,
        name: product.name,
        summary: product.summary,
        description: product.description,
        type: product.type,
        price: product.price,
        compareAtPrice: product.compareAtPrice ?? undefined,
        featured: Boolean(product.featured),
        partnerName: product.partnerName ?? undefined,
        validUntil: product.validUntil ?? undefined,
        tags: (product.tags ?? []).map((tag) => tag.label),
        cover: cover?.url ? {
          url: cover.url,
          alt: cover.alt || product.name,
          width: cover.width || 1200,
          height: cover.height || 800,
        } : undefined,
      }
    })
  })
