import { useEffect, useState } from 'react'
import { getAgentRunAccount } from '@/workos/actions/modules'
import { knownUsd } from '@/workos/lib/agent-costs'
import type { DefaultStudioAi, ModuleSnapshot } from '@/workos/lib/modules'

const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
export const formatUsd = (amount: number) => `$${usd.format(amount)}`
export const formatAiCost = (amount: number | undefined, rate: number) => knownUsd(amount) ? `${formatUsd(amount)} (≈ ${vnd.format(amount * rate)} ₫)` : 'Chưa rõ giá'
export const defaultAiLabels: Record<DefaultStudioAi, string> = { lovable: 'AI tích hợp sẵn', openai: 'OpenAI / tương thích', gemini: 'Gemini', 'agentrun-env': 'AgentRun (biến môi trường)', none: 'Chưa cấu hình' }
const sources = { 'agent-run': 'Lượt chạy trợ lý', 'sales-chat': 'Chat bán hàng', 'public-chat': 'Chat công khai', 'knowledge-test': 'Kiểm thử kiến thức', memory: 'Bộ nhớ', other: 'Nguồn khác' }

export function AiSpendStatus({ spend, compact = false }: { spend: NonNullable<ModuleSnapshot['spend']>; compact?: boolean }) {
  const { usedPct, activeAlertPct, warningLevel, monthlyAiBudgetUsd, usdVndRate } = spend
  const capped = usedPct !== null && usedPct + 1e-8 >= 100
  const critical = capped || warningLevel >= 3
  const color = critical ? 'text-danger-ink' : warningLevel === 2 ? 'text-warn-ink' : warningLevel ? 'text-warn' : 'text-ink-2'
  const status = capped ? 'Đã chạm trần' : activeAlertPct !== null ? `Đã chạm ngưỡng ${activeAlertPct}%` : ''
  const summary = <>Chi phí AI tháng này: {formatUsd(spend.usd)}{usedPct === null ? ' / Không giới hạn' : ` / ${formatUsd(monthlyAiBudgetUsd)}`} (≈ {vnd.format(spend.usd * usdVndRate)} ₫){status ? ` · ${status}` : ''}</>
  if (compact) return <a href="#/admin/agent" aria-label={`Chi phí AI tháng này: ${formatUsd(spend.usd)}${usedPct === null ? ', không giới hạn' : ` trên ${formatUsd(monthlyAiBudgetUsd)}`}${status ? `, ${status}` : ''}`} className="flex items-center gap-3 min-h-11 px-4 max-sm:px-3 py-2.5 border border-line rounded-r2 bg-white hover:bg-side min-w-0">
    <span className="size-8 rounded-full bg-accent-soft text-accent grid place-items-center flex-none" aria-hidden="true">✦</span>
    <span className="min-w-0 flex-1 grid">
      <span className="text-xs text-ink-3">Chi phí AI tháng này</span>
      <span className={`text-sm font-medium tabular-nums truncate ${color}`}>{formatUsd(spend.usd)}<span className="font-normal text-ink-3"> / {usedPct === null ? 'Không giới hạn' : formatUsd(monthlyAiBudgetUsd)}</span></span>
    </span>
    <span className="text-xs text-ink-3 tabular-nums text-right shrink-0">≈ {vnd.format(spend.usd * usdVndRate)} ₫{status ? <span className={`block ${color}`}>{status}</span> : null}</span>
  </a>
  const progress = Math.min(100, usedPct ?? 0)
  return <section className="min-w-0 grid gap-2 border border-line rounded-r2 p-4">
    <h2 className={`text-sm break-words ${color}`}>{summary}</h2>
    {usedPct !== null && <div role="progressbar" aria-label="Chi phí AI tháng này" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={`${Math.round(usedPct)}% ngân sách`} className="h-2 rounded-full overflow-hidden bg-soft"><div className={`h-full ${critical ? 'bg-danger' : warningLevel === 2 ? 'bg-orange-600' : warningLevel ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${progress}%` }} /></div>}
    <p className="text-xs text-ink-3">Tháng {spend.period} (UTC) · {spend.unknown} lượt chưa rõ giá · {spend.aiHardStop && monthlyAiBudgetUsd > 0 ? 'Bật chặn lượt mới' : 'Không chặn theo trần Studio'}. VND chỉ để tham khảo.</p>
    <details className="text-sm"><summary className="cursor-pointer min-h-11 content-center">Chi phí theo trợ lý và nguồn</summary>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="min-w-0"><h3 className="font-medium">Theo trợ lý</h3><ul>{spend.byAgent.map(bucket => <li key={bucket.id} className="break-words">{bucket.name}: {formatAiCost(bucket.usd, usdVndRate)}{bucket.unknown ? ` · ${bucket.unknown} chưa rõ giá` : ''}</li>)}</ul>{!spend.byAgent.length && <p>Chưa có lượt chạy.</p>}</div>
        <div className="min-w-0"><h3 className="font-medium">Theo nguồn</h3><ul>{spend.bySource.map(bucket => <li key={bucket.source}>{sources[bucket.source]}: {formatAiCost(bucket.usd, usdVndRate)}{bucket.unknown ? ` · ${bucket.unknown} chưa rõ giá` : ''}</li>)}</ul>{!spend.bySource.length && <p>Chưa có lời gọi.</p>}</div>
      </div>
    </details>
  </section>
}

export function AgentRunCredit({ rate, refreshKey, compact = false }: { rate: number; refreshKey: string; compact?: boolean }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof getAgentRunAccount>> | null>(null)
  useEffect(() => {
    let current = true
    function load() {
      void getAgentRunAccount().then(value => { if (current) setResult(value) }).catch(() => {
        if (current) setResult({ ok: false, message: 'Không đọc được số dư AgentRun. Hãy làm mới để thử lại.' })
      })
    }
    load()
    const timer = setInterval(load, 5 * 60_000)
    return () => { current = false; clearInterval(timer) }
  }, [refreshKey])
  const warning = result?.ok && result.lowCredit ? <p className="text-sm text-warn">Sắp hết credit AgentRun, lượt mới có thể bị từ chối (402).</p> : null
  if (compact) return warning
  const account = result?.ok ? result.account : null
  return <section className="min-w-0 grid gap-2 border border-line rounded-r2 p-4">
    <h2 className="text-sm font-medium">Credit AgentRun</h2>
    {!result ? <p role="status" className="text-xs">Đang đọc số dư AgentRun…</p> : !result.ok ? <p role="status" className="text-xs text-warn">{result.message}</p> : !account ? <p role="status" className="text-xs">AgentRun không cung cấp thông tin tài khoản cho kết nối này.</p> : <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div><dt>Số dư</dt><dd className="tabular-nums">{formatUsd(account.balance_usd)} (≈ {vnd.format(account.balance_usd * rate)} ₫)</dd></div>
      <div><dt>Đã dùng tháng này</dt><dd className="tabular-nums">{formatUsd(account.month_to_date_usd)}</dd></div>
      <div><dt>Trần tài khoản</dt><dd>{account.monthly_cap_usd === null ? 'Không đặt trần' : formatUsd(account.monthly_cap_usd)}</dd></div>
      <div><dt>Chặn khi chạm trần tài khoản</dt><dd>{account.hard_stop ? 'Đang bật' : 'Đang tắt'}</dd></div>
    </dl>}
    {warning}
  </section>
}
