import { expect, it } from 'vitest'
import { brandKitInput, formatBrandDigest } from '@/workos/lib/brand-kit'
import type { AgentRun } from '@/workos/lib/modules'
import { checkBrandDraft, orderCostLedger, orderAiCap } from './brand-assistant-policy'

const kit = () => brandKitInput.parse({ customer: 'c', name: 'Mộc An', colors: [{ name: 'Xanh', hex: '#123456', role: 'primary' }], fonts: [{ family: 'Inter', usage: 'body', fallback: 'sans-serif' }], logos: [{ media: 'logo', variant: 'primary', onDark: true }], voice: { tone: 'Trang trọng, nhẹ nhàng', avoidWords: [{ text: 'rẻ nhất' }, { text: 'sale+' }] }, rules: [{ kind: 'do', text: 'Bắt buộc: Hotline 1900 1234' }] })
it('keeps every execution rule, font, color and logo description in the full digest', () => {
  const data = kit()
  data.rules = [...Array.from({ length: 29 }, () => ({ kind: 'dont' as const, text: 'x'.repeat(200) })), { kind: 'do', text: 'Bắt buộc: final requirement' }]
  const full = formatBrandDigest(data, [], 40000)
  for (const text of ['#123456', 'Inter', 'trên nền tối', 'rẻ nhất', 'final requirement']) expect(full).toContain(text)
})
it('checks forbidden phrases case insensitively with Unicode normalization and word boundaries', () => {
  const issues = checkBrandDraft('RẺ   NHẤT! SALE+ hôm nay'.normalize('NFD'), kit())
  expect(issues.filter(i => i.kind === 'forbidden')).toHaveLength(2)
  const data = kit(); data.voice.avoidWords = [{ text: 'rẻ' }]
  expect(checkBrandDraft('trẻ em', data).filter(i => i.kind === 'forbidden')).toEqual([])
})
it('warns about required information and heuristic tone mismatches without asserting semantic approval', () => {
  const issues = checkBrandDraft('Okie, ưu đãi!!!', kit())
  expect(issues.filter(i => i.kind === 'tone')).toHaveLength(2)
  expect(issues).toContainEqual(expect.objectContaining({ kind: 'required', severity: 'warning' }))
  expect(issues.some(i => i.text.includes('toàn bộ ngữ nghĩa'))).toBe(true)
  expect(checkBrandDraft('Hotline 1900 1234', kit()).some(i => i.kind === 'required')).toBe(false)
})
it('reports missing brand context and keeps arbitrary design rules for human review', () => {
  expect(checkBrandDraft('Draft')).toEqual([expect.objectContaining({ kind: 'missing' })])
  const data = kit(); data.rules = [{ kind: 'do', text: 'Giữ logo bên trái' }]
  expect(checkBrandDraft('Draft', data)).toContainEqual(expect.objectContaining({ kind: 'manual', text: expect.stringContaining('Giữ logo bên trái') }))
})
it('sums one entry per run for the selected order and separates USD, estimates, confirmed credits and unknown usage', () => {
  const runs = [
    { id: '1', order: 'a', remoteCostUsd: .2, status: 'failed' },
    { id: '2', order: 'a', cost: { credits: 2, source: 'estimated' } },
    { id: '3', order: 'a', cost: { credits: 3, source: 'confirmed' } },
    { id: '4', order: 'a', remoteCostUsd: NaN },
    { id: '5', order: 'b', remoteCostUsd: 99 },
    { id: '1', order: 'a', remoteCostUsd: .2, status: 'failed' },
    { id: '6', order: 'a', remoteCostUsd: 0 },
  ] as unknown as AgentRun[]
  expect(orderCostLedger(runs, 'a', 1)).toMatchObject({ usedUsd: .2, capUsd: 1, confirmedCredits: 3, estimatedCredits: 2, unknown: 1 })
  expect(orderCostLedger(runs, 'a').entries).toHaveLength(5)
  expect(orderCostLedger([], 'a').capUsd).toBeNull()
  for (const value of [-1, NaN, Infinity, 100001]) expect(orderAiCap.safeParse(value).success).toBe(false)
  expect(orderAiCap.parse(0)).toBe(0)
  expect(orderAiCap.parse(null)).toBeNull()
})
