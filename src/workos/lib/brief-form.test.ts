import { expect, it } from 'vitest'
import { briefFormSchema, briefToText, cleanBriefAnswers, validateBrief, visibleFields, type BriefForm } from './brief-form'
import { defaultBriefForm, serviceBriefForm } from './brief-templates'

const form: BriefForm = { version: 1, fields: [
  { key: 'source', label: 'Nguồn', type: 'single_choice', required: true, options: [{ value: 'own', label: 'Có tư liệu' }, { value: 'studio', label: 'Studio đề xuất' }] },
  { key: 'file', label: 'Tư liệu', type: 'file', required: true, showIf: { field: 'source', operator: 'equals', value: 'own' } },
  { key: 'detail', label: 'Chi tiết', type: 'long_text', required: true, showIf: { field: 'file', operator: 'not_equals', value: '' } },
] }
it('shows chained fields only when their parent is visible and answered', () => {
  expect(visibleFields(form, { source: 'studio', file: 'stale' }).map(f => f.key)).toEqual(['source'])
  expect(visibleFields(form, { source: 'own', file: 'asset' }).map(f => f.key)).toEqual(['source', 'file', 'detail'])
  expect(validateBrief(form, { source: 'studio' })).toEqual({})
  expect(validateBrief(form, { source: 'own' })).toEqual({ file: expect.any(String) })
})
it('supports includes and not_equals without treating missing parents as answers', () => {
  const next: BriefForm = { version: 1, fields: [
    { key: 'channels', label: 'Kênh', type: 'multi_choice', required: false, options: [{ label: 'TikTok', value: 'tt' }] },
    { key: 'message', label: 'Thông điệp', type: 'short_text', required: true, showIf: { field: 'channels', operator: 'includes', value: 'tt' } },
  ] }
  expect(validateBrief(next, {})).toEqual({})
  expect(validateBrief(next, { channels: ['tt'] })).toHaveProperty('message')
  expect(validateBrief(next, { channels: ['tt', 'tt'] })).toHaveProperty('channels')
})
it('rejects duplicate keys, unknown conditions, cycles and invalid ranges', () => {
  expect(briefFormSchema.safeParse(form).success).toBe(true)
  expect(briefFormSchema.safeParse({ ...form, fields: [...form.fields, form.fields[0]] }).success).toBe(false)
  expect(briefFormSchema.safeParse({ ...form, fields: [{ ...form.fields[0], showIf: { field: 'missing', operator: 'equals', value: '' } }] }).success).toBe(false)
  expect(briefFormSchema.safeParse({ ...form, fields: [{ ...form.fields[0], showIf: { field: 'file', operator: 'equals', value: '' } }, form.fields[1]] }).success).toBe(false)
  expect(briefFormSchema.safeParse({ ...form, fields: [{ ...form.fields[0], min: 10, max: 1 }] }).success).toBe(false)
})
it('formats deterministically in form order and strips hidden or unknown answers', () => {
  const answers = { ignored: 'x', file: 'private', source: 'studio' }
  expect(briefToText(form, answers)).toBe('Nguồn: Studio đề xuất')
  expect(briefToText(form, { source: 'studio', file: 'private' })).toBe(briefToText(form, answers))
  expect(cleanBriefAnswers(form, answers)).toEqual({ source: 'studio' })
})
it('validates finite numbers, dates, URL schemes, color and choice values', () => {
  const next: BriefForm = { version: 1, fields: [
    { key: 'count', label: 'Số', type: 'number', required: true, min: 0, max: 5 },
    { key: 'date', label: 'Ngày', type: 'date', required: false },
    { key: 'url', label: 'URL', type: 'url', required: false },
    { key: 'color', label: 'Màu', type: 'color', required: false },
  ] }
  expect(validateBrief(next, { count: 0, date: '2026-12-04', url: 'https://example.com', color: '#aabbcc' })).toEqual({})
  expect(Object.keys(validateBrief(next, { count: NaN, date: '2026-02-30', url: 'javascript:alert(1)', color: 'red' }))).toEqual(['count', 'date', 'url', 'color'])
  expect(validateBrief(form, { source: 'forged' })).toHaveProperty('source')
})
it('provides templates including conditional video assets and handles empty payload groups', () => {
  for (const code of ['post', 'logo', 'video', 'landing', 'qc']) expect(briefFormSchema.safeParse(defaultBriefForm(code)).success).toBe(true)
  expect(serviceBriefForm('video', {})).toEqual(defaultBriefForm('video'))
  expect(serviceBriefForm('custom', undefined)).toBeUndefined()
})
