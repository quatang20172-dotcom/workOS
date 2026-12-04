import { z } from 'zod'

export const briefFieldTypes = ['short_text', 'long_text', 'single_choice', 'multi_choice', 'number', 'date', 'url', 'file', 'color', 'brand_kit'] as const
const slug = z.string().regex(/^[a-z][a-z0-9_]*$/).max(64)
export const briefFormSchema = z.object({
  version: z.number().int().positive(),
  fields: z.array(z.object({
    key: slug, label: z.string().trim().min(1).max(160), help: z.string().max(600).optional(),
    type: z.enum(briefFieldTypes), required: z.boolean().default(false),
    options: z.array(z.object({ label: z.string().min(1).max(160), value: z.string().min(1).max(160) })).max(50).optional(),
    min: z.number().finite().optional(), max: z.number().finite().optional(), accept: z.string().max(300).optional(),
    showIf: z.object({ field: slug, operator: z.enum(['equals', 'not_equals', 'includes']), value: z.union([z.string(), z.number(), z.boolean()]) }).optional(),
  }).strict()).max(50),
}).strict().superRefine((form, ctx) => {
  const keys = new Set<string>()
  form.fields.forEach((field, index) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', path: ['fields', index], message })
    if (keys.has(field.key)) issue('Key bị trùng.')
    keys.add(field.key)
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) issue('Min phải nhỏ hơn hoặc bằng max.')
    if (['single_choice', 'multi_choice'].includes(field.type) && !field.options?.length) issue('Cần ít nhất một lựa chọn.')
    if (new Set(field.options?.map(o => o.value)).size !== (field.options?.length ?? 0)) issue('Giá trị lựa chọn bị trùng.')
  })
  const byKey = new Map(form.fields.map(f => [f.key, f]))
  form.fields.forEach((field, index) => {
    const seen = new Set([field.key])
    let parent = field.showIf?.field
    while (parent) {
      if (!byKey.has(parent) || seen.has(parent)) {
        ctx.addIssue({ code: 'custom', path: ['fields', index, 'showIf'], message: 'Điều kiện trỏ tới field không tồn tại hoặc tạo vòng lặp.' })
        break
      }
      seen.add(parent)
      parent = byKey.get(parent)?.showIf?.field
    }
  })
})
export type BriefForm = z.infer<typeof briefFormSchema>
export type BriefAnswers = Record<string, string | number | string[]>

export function visibleFields(form: BriefForm, answers: Record<string, unknown>) {
  const byKey = new Map(form.fields.map(f => [f.key, f]))
  const visible = (key: string, seen = new Set<string>()): boolean => {
    const field = byKey.get(key)
    if (!field || seen.has(key)) return false
    if (!field.showIf) return true
    seen.add(key)
    const condition = field.showIf
    if (!visible(condition.field, seen)) return false
    const value = answers[condition.field]
    if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) return false
    if (condition.operator === 'equals') return value === condition.value
    if (condition.operator === 'not_equals') return value !== condition.value
    return Array.isArray(value) && value.includes(condition.value)
  }
  return form.fields.filter(f => visible(f.key))
}

export function validateBrief(form: BriefForm, answers: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const field of visibleFields(form, answers)) {
    const value = answers[field.key]
    const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)
    if (empty) { if (field.required) errors[field.key] = 'Vui lòng trả lời câu hỏi này.'; continue }
    let valid = true
    if (field.type === 'number') valid = typeof value === 'number' && Number.isFinite(value)
    else if (field.type === 'multi_choice') valid = Array.isArray(value) && value.every(v => typeof v === 'string' && field.options?.some(o => o.value === v)) && new Set(value).size === value.length
    else {
      valid = typeof value === 'string' && value.length <= (field.type === 'long_text' ? 4000 : 1000)
      if (typeof value === 'string') {
        if (field.type === 'single_choice') valid = Boolean(field.options?.some(o => o.value === value))
        if (field.type === 'color') valid = /^#[0-9a-f]{6}$/i.test(value)
        if (field.type === 'date') valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
        if (field.type === 'url') { try { valid = ['https:', 'http:'].includes(new URL(value).protocol) } catch { valid = false } }
        if (field.type === 'file' || field.type === 'brand_kit') valid = /^[a-zA-Z0-9_-]{1,100}$/.test(value)
      }
    }
    const size = typeof value === 'number' ? value : typeof value === 'string' || Array.isArray(value) ? value.length : 0
    if ((field.min !== undefined && size < field.min) || (field.max !== undefined && size > field.max)) valid = false
    if (!valid) errors[field.key] = 'Câu trả lời không hợp lệ hoặc vượt giới hạn.'
  }
  return errors
}

export function cleanBriefAnswers(form: BriefForm, answers: Record<string, unknown>): BriefAnswers {
  return Object.fromEntries(visibleFields(form, answers).filter(f => answers[f.key] !== undefined).map(f => [f.key, answers[f.key]])) as BriefAnswers
}

export function briefToText(form: BriefForm, answers: Record<string, unknown>): string {
  return visibleFields(form, answers).flatMap(field => {
    const value = answers[field.key]
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return []
    const label = (v: unknown) => field.options?.find(o => o.value === v)?.label ?? String(v)
    return [`${field.label}: ${Array.isArray(value) ? value.map(label).join(', ') : label(value)}`]
  }).join('\n')
}
