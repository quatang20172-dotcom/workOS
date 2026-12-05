import { z } from 'zod'
import type { BrandKitData } from '@/workos/lib/brand-kit'
import type { AgentRun } from '@/workos/lib/modules'

export type BrandIssue = { kind: 'missing' | 'forbidden' | 'required' | 'tone' | 'manual'; severity: 'high' | 'warning' | 'info'; text: string }
const normalize = (value: string) => value.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim()
// Match complete words/phrases, including Vietnamese letters, rather than substrings of other words.
function contains(text: string, phrase: string) {
  const escaped = normalize(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return Boolean(escaped) && new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(normalize(text))
}
export function checkBrandDraft(draft: string, kit?: BrandKitData | null): BrandIssue[] {
  if (!kit) return [{ kind: 'missing', severity: 'warning', text: 'Đơn chưa có Brand Kit đã chốt. Hãy hoàn thiện Brand Kit và xác nhận quy chuẩn với khách.' }]
  const issues: BrandIssue[] = []
  for (const word of kit.voice.avoidWords) if (contains(draft, word.text)) issues.push({ kind: 'forbidden', severity: 'high', text: `Có từ cấm: “${word.text}”.` })
  for (const rule of kit.rules) {
    const required = rule.kind === 'do' ? /^bắt buộc\s*:\s*(.+)$/iu.exec(rule.text)?.[1]?.trim() : undefined
    if (required) {
      if (!contains(draft, required)) issues.push({ kind: 'required', severity: 'warning', text: `Thiếu thông tin bắt buộc: “${required}”.` })
    } else issues.push({ kind: 'manual', severity: 'info', text: `Người duyệt xác nhận ${rule.kind === 'do' ? 'nên' : 'không'}: ${rule.text}` })
  }
  const tone = normalize(kit.voice.tone)
  if (/trang trọng|chuyên nghiệp/u.test(tone) && ['oke', 'okie', 'lol', 'haha', 'hihi'].some(word => contains(draft, word))) {
    issues.push({ kind: 'tone', severity: 'warning', text: 'Có tiếng lóng có thể chưa phù hợp giọng trang trọng/chuyên nghiệp.' })
  }
  if (/điềm tĩnh|nhẹ nhàng/u.test(tone) && /!{2,}/u.test(draft)) issues.push({ kind: 'tone', severity: 'warning', text: 'Dấu chấm than liên tiếp có thể chưa phù hợp giọng điềm tĩnh/nhẹ nhàng.' })
  if (tone) issues.push({ kind: 'manual', severity: 'info', text: `Đọc lại giọng văn: ${kit.voice.tone}. Bộ luật không xác nhận được toàn bộ ngữ nghĩa.` })
  issues.push({ kind: 'manual', severity: 'info', text: 'Màu, font và logo cần kiểm tra trên thiết kế; văn bản không chứng minh tính nhất quán hình ảnh.' })
  return issues
}
const amount = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
// Persisted agent-runs are the ledger: one row per run ID, no mutable order total or currency conversion.
export function orderCostLedger(runs: AgentRun[], orderId: string, cap?: unknown) {
  const entries = [...new Map(runs.filter(r => r.order === orderId).map(r => [r.id, r])).values()].map(run => ({
    id: run.id, at: run.createdAt, agent: run.agentName, status: run.status,
    usd: amount(run.remoteCostUsd), credits: amount(run.cost?.credits), source: run.cost?.source ?? null,
  }))
  return {
    entries, capUsd: amount(cap), usedUsd: entries.reduce((sum, e) => sum + (e.usd ?? 0), 0),
    confirmedCredits: entries.reduce((sum, e) => sum + (e.source === 'confirmed' ? e.credits ?? 0 : 0), 0),
    estimatedCredits: entries.reduce((sum, e) => sum + (e.source === 'estimated' ? e.credits ?? 0 : 0), 0),
    unknown: entries.filter(e => e.usd === null && e.credits === null).length,
  }
}

export const orderAiCap = z.number().finite().min(0).max(100000).nullable()
