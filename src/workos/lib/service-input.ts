import { z } from 'zod'

export const serviceOptionInput = z.object({
  code: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,59}$/),
  label: z.string().trim().min(1).max(160),
  price: z.number().int().min(0).max(100000000),
})
export const serviceOptionsInput = z.array(serviceOptionInput).max(30).refine(options => new Set(options.map(o => o.code)).size === options.length, 'Mã tùy chọn bị trùng.')
export const createServiceInput = z.object({
  code: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, 'Mã gồm chữ thường, số và dấu gạch ngang.'),
  name: z.string().trim().min(2).max(160), shortName: z.string().trim().min(2).max(80),
  description: z.string().trim().min(3).max(3000),
  basePrice: z.number().int().min(100000).max(100000000),
  rushSurcharge: z.number().int().min(0).max(100000000),
  includedRevisions: z.number().int().min(0).max(10),
  slaDays: z.number().int().min(1).max(365), active: z.boolean(),
  deliverables: z.array(z.object({ label: z.string().trim().min(1).max(160) })).min(1).max(30),
  options: serviceOptionsInput,
})