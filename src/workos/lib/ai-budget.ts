import { z } from 'zod'

export const defaultAiBudget = { monthlyAiBudgetUsd: 0, aiAlertPcts: [50, 80, 100], aiHardStop: false, usdVndRate: 25_500 }
export type AiBudgetSettings = typeof defaultAiBudget
export const aiBudgetSchema = z.object({
  monthlyAiBudgetUsd: z.number({ invalid_type_error: 'Nhập ngân sách từ 0 đến 10.000 USD.' }).finite('Ngân sách phải là số hữu hạn.').min(0, 'Ngân sách không được âm.').max(10_000, 'Ngân sách tối đa 10.000 USD.').default(defaultAiBudget.monthlyAiBudgetUsd),
  aiAlertPcts: z.array(z.number({ invalid_type_error: 'Nhập tỷ lệ hợp lệ.' }).int('Ngưỡng phải là số nguyên.').min(1, 'Ngưỡng tối thiểu 1%.').max(100, 'Ngưỡng tối đa 100%.'), { invalid_type_error: 'Nhập danh sách ngưỡng cảnh báo.' }).min(1, 'Nhập ít nhất một ngưỡng.').max(100, 'Tối đa 100 ngưỡng.').transform(values => [...new Set(values)].sort((left, right) => left - right)).default(defaultAiBudget.aiAlertPcts),
  aiHardStop: z.boolean({ invalid_type_error: 'Chọn bật hoặc tắt chặn lượt mới.' }).default(defaultAiBudget.aiHardStop),
  usdVndRate: z.number({ invalid_type_error: 'Nhập tỷ giá từ 10.000 đến 40.000 ₫.' }).int('Tỷ giá phải là số nguyên.').min(10_000, 'Tỷ giá tối thiểu 10.000 ₫.').max(40_000, 'Tỷ giá tối đa 40.000 ₫.').default(defaultAiBudget.usdVndRate),
})

export function exceedsUsdLimit(limit: number, spent: number, reservation = 0) {
  if (limit <= 0) return false
  const rounding = Number.EPSILON * limit * 4
  return spent >= limit - rounding || spent + reservation > limit + rounding
}
