import { z } from 'zod'
import { aiBudgetSchema } from './ai-budget'
import { legalSchema } from './legal'
const text = z.string().trim().max(240)
const money = z.number().finite().min(0).max(10_000_000)
export const settingsSections = {
  'phap-ly': { label: 'Pháp lý', description: 'Bản mẫu – cần luật sư xem. Đổi phiên bản khi thay nội dung; bổ sung thông tin công ty trước mở bán.', schema: legalSchema },
  'doanh-nghiep': { label: 'Studio', description: 'Thông tin Studio và hỗ trợ khách hàng.', schema: z.object({ studioName: text.min(1).default('AI Studio'), logoUrl: z.string().url().startsWith('https://').or(z.literal('')).default(''), supportContact: text.default(''), hours: text.min(1).default('8:00–21:00') }) },
  'bao-gia': { label: 'Báo giá & cọc', description: 'Áp dụng cho báo giá mới; giữ điều khoản đơn đã chốt.', schema: z.object({ quoteTtlH: z.number().int().min(1).max(168).default(24), depositPct: z.number().int().min(20).max(100).default(50), smallOrder: money.default(500_000), extraRevision: money.max(5_000_000).default(200_000) }) },
  'thanh-toan': { label: 'Thanh toán', description: 'Cấu hình nhận tiền. Kiểm tra chỉ xác nhận cấu hình webhook, không chứng minh thanh toán thật.', schema: z.object({ gateway: z.enum(['payOS', 'SePay']).default('payOS'), bankName: text.min(1).default('MB Bank · Ngân hàng Quân Đội'), bankAccount: text.min(1).default('0901 2345 6789'), accountName: text.min(1).default('HKD AI STUDIO'), qrTtlMin: z.number().int().min(5).max(60).default(15) }) },
  'hoa-don': { label: 'Hóa đơn', description: 'Thông tin hiển thị trên hóa đơn.', schema: z.object({ businessName: text.min(1).default('HKD AI Studio'), taxId: z.string().trim().regex(/^(?:\d{10}(?:-?\d{3})?)?$/, 'MST cần 10 hoặc 13 chữ số.').default('') }) },
  'ai-chi-phi': { label: 'Trợ lý AI & chi phí', description: 'Đặt trần chi phí USD đã ghi nhận theo tháng UTC và tỷ giá VND tham khảo. Khoản chưa rõ giá không tính vào trần.', schema: z.object({ ...aiBudgetSchema.shape, aiEnabled: z.boolean().default(true), modelBudgetPct: z.number().int().min(5).max(30).default(12), monthlyBudgetUsd: money.default(0), orderBudgetUsd: money.default(0) }) },
  'thong-bao': { label: 'Thông báo', description: 'Mặc định cho khách mới. Kết nối kênh do B30 quản lý.', schema: z.object({ notificationDefaults: z.object({ draft: z.boolean().default(true), payment: z.boolean().default(true), marketing: z.boolean().default(false) }).default({ draft: true, payment: true, marketing: false }) }) },
  'bao-mat': { label: 'Bảo mật', description: 'Chính sách tham chiếu cho quản trị; thời gian phiên thực tế do nhà cung cấp xác thực quản lý.', schema: z.object({ passwordMinLength: z.number().int().min(8).max(128).default(12), sessionMinutes: z.number().int().min(5).max(43200).default(480) }) },
} as const
export type SettingsSection = keyof typeof settingsSections
export type SettingsAudit = { id: string; actor: string; at: string; section: SettingsSection; before: Record<string, unknown>; after: Record<string, unknown> }
export function sectionValues(section: SettingsSection, source: Record<string, unknown>): Record<string, unknown> {
  const schema = settingsSections[section].schema
  const defaults = schema.parse({})
  return Object.fromEntries(Object.keys(defaults).map(key => [key, source[key] ?? defaults[key as keyof typeof defaults]]))
}
export const settingsLabels: Record<string, string> = { legalVersion: 'Phiên bản đồng ý', legalTerms: 'Điều khoản dịch vụ', legalPrivacy: 'Chính sách bảo mật', legalRefund: 'Chính sách hoàn tiền / hủy', studioName: 'Tên Studio', logoUrl: 'Logo (URL HTTPS)', supportContact: 'Liên hệ hỗ trợ', hours: 'Giờ làm việc', quoteTtlH: 'Hiệu lực báo giá (giờ)', depositPct: 'Tỷ lệ cọc (%)', smallOrder: 'Đơn nhỏ trả 100% dưới (đ)', extraRevision: 'Giá lượt sửa (đ)', gateway: 'Cổng thanh toán', bankName: 'Ngân hàng', bankAccount: 'Số tài khoản', accountName: 'Chủ tài khoản', qrTtlMin: 'Hạn QR (phút)', businessName: 'Tên trên hóa đơn', taxId: 'Mã số thuế', aiEnabled: 'Bật trợ lý trả lời', modelBudgetPct: 'Ngân sách AI trên đơn (%)', monthlyAiBudgetUsd: 'Trần chi phí Studio (USD/tháng, 0 = không giới hạn)', aiAlertPcts: 'Ngưỡng cảnh báo (%)', aiHardStop: 'Chặn lượt mới khi chạm trần', usdVndRate: 'Tỷ giá tham khảo (₫/USD)', monthlyBudgetUsd: 'Ngân sách tháng dự kiến (USD, 0 = chưa đặt)', orderBudgetUsd: 'Ngân sách đơn (USD, 0 = chưa đặt)', passwordMinLength: 'Độ dài mật khẩu tham chiếu', sessionMinutes: 'Thời gian phiên tham chiếu (phút)' }
