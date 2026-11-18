import type { User } from '@/workos/server/types'
import type { File } from '@/workos/server/payload-lite'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'

export type AdminProduct = {
  id: string; slug: string; name: string; summary: string; description: string
  type: 'file' | 'coupon' | 'deal'; price: number; compareAtPrice?: number | null
  active: boolean; featured: boolean; partnerName?: string | null; validUntil?: string | null
  tags: string[]; coverUrl?: string; coverId?: string; fileId?: string; fileName?: string
  redemptionUrl?: string | null; redemptionInstructions?: string | null
  appliesToServices: string[]; discountType?: 'percent' | 'fixed' | null; discountValue?: number | null
  durationDays?: number | null; couponTerms?: string | null
  codes: { total: number; available: number }; sold: number; downloads: number
}
export type ProductInput = Omit<AdminProduct, 'id' | 'coverUrl' | 'fileName' | 'codes' | 'sold' | 'downloads'> & { id?: string }
type Upload = { name: string; type: string; dataUrl: string }
type R<T> = ({ ok: true } & T) | { ok: false; error: string }

const staff = async () => {
  const u = await appAuth.currentUser() as User | null
  return u && hasStaffPermission(u as never, 'services.manage') ? u : null
}
const rid = (v: unknown) => v == null ? undefined : String(typeof v === 'object' && 'id' in (v as object) ? (v as { id: unknown }).id : v)
const toFile = (u: Upload): File => {
  const b64 = u.dataUrl.split(',')[1] ?? ''
  const bin = atob(b64); const data = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i)
  return { data, mimetype: u.type || 'application/octet-stream', name: u.name.replace(/[^\w.\-]+/g, '_'), size: data.length }
}
const msg = (e: unknown) => e instanceof Error ? e.message : 'Đã có lỗi xảy ra.'

export async function listAdminProducts(): Promise<R<{ products: AdminProduct[]; services: { id: string; name: string }[] }>> {
  const user = await staff(); if (!user) return { ok: false, error: 'Bạn không có quyền quản lý kho tài nguyên.' }
  const payload = await getPayloadClient()
  const [products, codes, purchases, services] = await Promise.all([
    payload.find({ collection: 'digital-products', limit: 500, sort: '-createdAt', depth: 1, user, overrideAccess: false }),
    payload.find({ collection: 'coupon-codes', limit: 5000, depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'digital-purchases', limit: 5000, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'services', limit: 100, depth: 0, overrideAccess: true }),
  ])
  return { ok: true, services: services.docs.map((x: any) => ({ id: String(x.id), name: x.name ?? x.title ?? String(x.id) })), products: products.docs.map((p: any) => {
    const mine = codes.docs.filter((c: any) => rid(c.product) === String(p.id))
    const bought = purchases.docs.filter((x: any) => rid(x.product) === String(p.id) && x.status === 'fulfilled')
    return {
      id: String(p.id), slug: p.slug, name: p.name, summary: p.summary, description: p.description, type: p.type,
      price: p.price, compareAtPrice: p.compareAtPrice ?? null, active: !!p.active, featured: !!p.featured,
      partnerName: p.partnerName ?? null, validUntil: p.validUntil ?? null, tags: (p.tags ?? []).map((t: any) => t.label),
      coverUrl: p.cover?.url, coverId: rid(p.cover), fileId: rid(p.deliveryFile), fileName: p.deliveryFile?.label ?? p.deliveryFile?.filename,
      redemptionUrl: p.redemptionUrl ?? null, redemptionInstructions: p.redemptionInstructions ?? null,
      appliesToServices: (p.appliesToServices ?? []).map(rid), discountType: p.discountType ?? null, discountValue: p.discountValue ?? null,
      durationDays: p.durationDays ?? null, couponTerms: p.couponTerms ?? null,
      codes: { total: mine.length, available: mine.filter((c: any) => c.status === 'available').length },
      sold: bought.length, downloads: bought.reduce((s: number, x: any) => s + (x.downloadCount ?? 0), 0),
    } satisfies AdminProduct
  }) }
}

export async function saveAdminProduct(input: ProductInput, cover?: Upload | null, file?: Upload | null): Promise<R<{ id: string }>> {
  const user = await staff(); if (!user) return { ok: false, error: 'Bạn không có quyền quản lý kho tài nguyên.' }
  const payload = await getPayloadClient()
  try {
    let coverId = input.coverId, fileId = input.fileId
    if (cover?.dataUrl) coverId = String((await payload.create({ collection: 'media', data: { alt: input.name }, file: toFile(cover), user, overrideAccess: false }) as any).id)
    if (file?.dataUrl) fileId = String((await payload.create({ collection: 'digital-assets', data: { label: file.name }, file: toFile(file), user, overrideAccess: false }) as any).id)
    const data: Record<string, unknown> = {
      name: input.name.trim(), slug: input.slug.trim(), summary: input.summary.trim(), description: input.description.trim(),
      type: input.type, price: Number(input.price) || 0, compareAtPrice: input.compareAtPrice ? Number(input.compareAtPrice) : null,
      active: !!input.active, featured: !!input.featured, partnerName: input.partnerName || null, validUntil: input.validUntil || null,
      tags: (input.tags ?? []).filter(Boolean).map((label) => ({ label })), cover: coverId ?? null,
      deliveryFile: input.type === 'file' ? fileId ?? null : null,
      redemptionUrl: input.type === 'deal' ? input.redemptionUrl || null : null, redemptionInstructions: input.redemptionInstructions || null,
      appliesToServices: input.type === 'coupon' ? input.appliesToServices : [],
      discountType: input.type === 'coupon' ? input.discountType || null : null,
      discountValue: input.type === 'coupon' && input.discountValue ? Number(input.discountValue) : null,
      durationDays: input.type === 'coupon' && input.durationDays ? Number(input.durationDays) : null,
      couponTerms: input.type === 'coupon' ? input.couponTerms || null : null,
    }
    const doc: any = input.id
      ? await payload.update({ collection: 'digital-products', id: input.id, data, user, overrideAccess: false })
      : await payload.create({ collection: 'digital-products', data, user, overrideAccess: false })
    return { ok: true, id: String(doc.id) }
  } catch (e) { return { ok: false, error: msg(e) } }
}

export async function addCouponCodes(productId: string, raw: string): Promise<R<{ added: number; skipped: number }>> {
  const user = await staff(); if (!user) return { ok: false, error: 'Bạn không có quyền quản lý kho tài nguyên.' }
  const payload = await getPayloadClient()
  const list = [...new Set(raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))].slice(0, 1000)
  let added = 0, skipped = 0
  for (const code of list) {
    try { await payload.create({ collection: 'coupon-codes', data: { product: productId, code, status: 'available' }, user, overrideAccess: false }); added++ }
    catch { skipped++ }
  }
  return { ok: true, added, skipped }
}

export async function deleteAdminProduct(id: string): Promise<R<{}>> {
  const user = await staff(); if (!user) return { ok: false, error: 'Bạn không có quyền quản lý kho tài nguyên.' }
  const payload = await getPayloadClient()
  const sold = await payload.find({ collection: 'digital-purchases', where: { product: { equals: id } }, limit: 1, overrideAccess: true })
  if (sold.docs.length) return { ok: false, error: 'Sản phẩm đã có người mua, hãy tắt "Đang bán" thay vì xoá.' }
  try {
    const codes = await payload.find({ collection: 'coupon-codes', where: { product: { equals: id } }, limit: 5000, overrideAccess: true })
    for (const c of codes.docs as any[]) await payload.delete({ collection: 'coupon-codes', id: c.id, overrideAccess: true })
    await payload.delete({ collection: 'digital-products', id, user, overrideAccess: false }); return { ok: true }
  }
  catch (e) { return { ok: false, error: msg(e) } }
}
