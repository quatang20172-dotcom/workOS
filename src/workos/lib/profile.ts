import { z } from 'zod'

const text = z.string().trim().max(160)
export const vietnamPhone = z.string().trim().refine(v => !v || /^(?:0|\+84)[35789]\d{8}$/.test(v), 'Số điện thoại Việt Nam chưa hợp lệ.')
export const taxNumber = z.string().trim().refine(v => !v || /^\d{10}(?:-?\d{3})?$/.test(v), 'MST cần 10 hoặc 13 số.')
const optionalEmail = z.union([z.literal(''), z.string().trim().email('Email chưa hợp lệ.').max(254)])
export const profileInput = z.object({
  name: text.min(2, 'Họ tên cần ít nhất 2 ký tự.'), phone: vietnamPhone, zalo: vietnamPhone, title: text,
  businessName: text, taxId: taxNumber, industry: text, billingAddress: z.string().trim().max(1000),
  contacts: z.array(z.object({ name: text.min(2), role: text, phone: vietnamPhone, email: optionalEmail, notify: z.boolean() }).strict()).max(20),
  notifications: z.object({ draft: z.boolean(), payment: z.boolean(), marketing: z.boolean(), inputRequired: z.boolean(), delivery: z.boolean() }).strict(),
  language: z.enum(['vi', 'en']), timezone: z.string().max(80).refine(v => { try { new Intl.DateTimeFormat('vi', { timeZone: v }); return true } catch { return false } }, 'Múi giờ chưa hợp lệ.'),
  experience: z.enum(['', 'junior', 'middle', 'senior', 'expert']),
  portfolio: z.union([z.literal(''), z.string().max(1000).url().refine(v => /^https?:\/\//.test(v), 'Dùng liên kết HTTPS hoặc HTTP.')]),
  skills: z.array(text.min(1)).max(100),
}).strict()
export type ProfileInput = z.infer<typeof profileInput>
export type ProfileView = { id: string; email: string; role: string; readOnly: boolean; avatarUrl: string | null; data: ProfileInput; capacity: number; workingHours: string }
export function profileCompletion(data: ProfileInput, role: string, avatar = false) {
  const fields: [string, boolean][] = [ ['Ảnh đại diện', avatar], ['Họ tên', !!data.name.trim()], ['Số điện thoại', !!data.phone], ['Zalo', !!data.zalo], ['Chức danh', !!data.title] ]
  if (role === 'customer') fields.push(['Tên doanh nghiệp', !!data.businessName], ['Mã số thuế', !!data.taxId], ['Địa chỉ hóa đơn', !!data.billingAddress], ['Ngành', !!data.industry], ['Người liên hệ', data.contacts.length > 0])
  else fields.push(['Kỹ năng', data.skills.length > 0], ['Kinh nghiệm', !!data.experience], ['Portfolio', !!data.portfolio])
  return { percent: Math.round(fields.filter(([, filled]) => filled).length / fields.length * 100), missing: fields.filter(([, filled]) => !filled).map(([label]) => label) }
}
