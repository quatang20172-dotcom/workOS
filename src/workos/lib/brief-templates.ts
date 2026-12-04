import { packageBriefForm } from './sme-packages'
import { briefFormSchema, type BriefForm } from './brief-form'

// Catalog fallback also covers existing documents without rewriting stored services.
export function defaultBriefForm(code: string): BriefForm | undefined {
  const common: BriefForm['fields'] = [
    { key: 'goal', label: 'Bạn muốn có gì trong 7 ngày tới?', type: 'long_text', required: true, max: 1200 },
    { key: 'audience', label: 'Khách hàng mục tiêu', type: 'short_text', required: true, max: 300 },
    { key: 'brand_kit', label: 'Bộ thương hiệu', type: 'brand_kit', required: false },
  ]
  const fields: Record<string, BriefForm['fields']> = {
    logo: [{ key: 'style', label: 'Phong cách thiết kế', type: 'long_text', required: true }],
    post: [{ key: 'message', label: 'Thông điệp và nội dung bài đăng', type: 'long_text', required: true }],
    video: [
      { key: 'source', label: 'Nguồn hình ảnh', type: 'single_choice', required: true, options: [{ label: 'Tôi có tư liệu', value: 'own' }, { label: 'Studio đề xuất', value: 'studio' }] },
      { key: 'footage', label: 'Tư liệu video / ảnh', type: 'file', required: true, accept: 'image/png,image/jpeg,image/webp,video/mp4', showIf: { field: 'source', operator: 'equals', value: 'own' } },
      { key: 'message', label: 'Thông điệp và lời kêu gọi hành động', type: 'long_text', required: true },
    ],
    landing: [{ key: 'offer', label: 'Sản phẩm / ưu đãi chính', type: 'long_text', required: true }, { key: 'reference', label: 'Trang tham khảo', type: 'url', required: false }],
    qc: [{ key: 'checklist', label: 'Tiêu chí cần kiểm tra', type: 'long_text', required: true }, { key: 'reference', label: 'Liên kết sản phẩm', type: 'url', required: true }],
  }
  return fields[code] ? { version: 1, fields: [...common, ...fields[code]] } : undefined
}

export function serviceBriefForm(code: string, stored?: unknown): BriefForm | undefined {
  // payload-lite initializes optional groups as empty objects on create.
  if (stored && typeof stored === 'object' && Object.keys(stored).length) return briefFormSchema.parse(stored)
  return packageBriefForm(code) ?? defaultBriefForm(code)
}
