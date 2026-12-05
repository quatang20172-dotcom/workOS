import type { BriefForm } from './brief-form'
import { defaultBriefForm } from './brief-templates'

export const SME_PACKAGES = [
  { code: 'sme-weekly', name: 'Lịch nội dung tuần', components: ['post'], description: 'Lên lịch và chuẩn bị nội dung mạng xã hội cho một tuần.', deliverables: ['Lịch đăng 7 ngày', '6 bài viết kèm 6 ảnh PNG', 'File nội dung chỉnh sửa được'], basePrice: 1490000, includedRevisions: 2, slaDays: 4, depositPct: 50, skills: ['social-content', 'design', 'qc'], permissions: ['work.manage', 'approvals.manage'] },
  { code: 'sme-sales', name: 'Bộ nội dung bán hàng', components: ['post'], description: 'Bài viết và ảnh sản phẩm từ tư liệu được phép sử dụng của bạn.', deliverables: ['3 bài giới thiệu sản phẩm và lời kêu gọi hành động', '6 ảnh sản phẩm PNG', 'Bản nội dung chỉnh sửa được'], basePrice: 1990000, includedRevisions: 2, slaDays: 4, depositPct: 50, skills: ['copywriting', 'product-design', 'qc'], permissions: ['work.manage', 'approvals.manage'] },
  { code: 'sme-landing', name: 'Trang đích có kiểm tra chất lượng', components: ['landing', 'qc'], description: 'Một trang giới thiệu sản phẩm hoặc dịch vụ, kèm kiểm tra chất lượng trước khi gửi duyệt.', deliverables: ['Landing page tối ưu điện thoại', 'Form nhận yêu cầu', 'Báo cáo kiểm tra chất lượng và hướng dẫn chỉnh nội dung'], basePrice: 3900000, includedRevisions: 3, slaDays: 7, depositPct: 50, skills: ['landing-page', 'copywriting', 'qc'], permissions: ['work.manage', 'approvals.manage'] },
] as const

export const smePackage = (code: string) => SME_PACKAGES.find(p => p.code === code)

export function packageBriefForm(code: string): BriefForm | undefined {
  const pack = smePackage(code)
  if (!pack) return undefined
  const fields = new Map<string, BriefForm['fields'][number]>()
  for (const component of pack.components) {
    for (const field of defaultBriefForm(component)?.fields ?? []) {
      const previous = fields.get(field.key)
      fields.set(field.key, { ...field, required: Boolean(previous?.required || field.required) })
    }
  }
  // A new landing page has no existing URL to provide before production.
  if (code === 'sme-landing') fields.set('reference', { key: 'reference', label: 'Trang tham khảo (nếu có)', type: 'url', required: false })
  if (code === 'sme-sales') fields.set('products', { key: 'products', label: 'Sản phẩm, giá và tư liệu có quyền sử dụng', type: 'long_text', required: true })
  return { version: 1, fields: [...fields.values()] }
}

export type PackageSnapshot = {
  code: string; name: string; price: number; includedRevisions: number; slaDays: number; depositPct: number
  components: string[]; deliverables: string[]; skills: string[]; permissions: string[]
}
export function snapshotPackage(service: { code: string; name: string; basePrice: number; includedRevisions: number; slaDays: number; deliverables?: { label: string }[] }): PackageSnapshot | null {
  const pack = smePackage(service.code)
  return pack ? { code: service.code, name: service.name, price: service.basePrice, includedRevisions: service.includedRevisions, slaDays: service.slaDays, depositPct: pack.depositPct, components: [...pack.components], deliverables: (service.deliverables ?? []).map(d => d.label), skills: [...pack.skills], permissions: [...pack.permissions] } : null
}

export function recommendPackage(industry = '', goal = '') {
  if (/landing|website|trang|tư vấn/i.test(goal)) return 'sme-landing'
  if (/bán|sản phẩm|ưu đãi/i.test(goal)) return 'sme-sales'
  return /Giáo dục|Dịch vụ/i.test(industry) ? 'sme-landing' : 'sme-weekly'
}
