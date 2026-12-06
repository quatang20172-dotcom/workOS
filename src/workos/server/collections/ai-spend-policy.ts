import type { Payload } from '../payload-lite'
import { APIError } from '../payload-lite'
import { aiBudgetSchema, exceedsUsdLimit, type AiBudgetSettings } from '@/workos/lib/ai-budget'
import { aiSpend, knownUsd, type AiUsageEvent } from '@/workos/lib/agent-costs'
import { periodOf } from '@/workos/lib/billing'
import type { AgentRun } from '@/workos/lib/modules'

const readOptions = { overrideAccess: true, depth: 0, limit: 0 }

export async function studioSpend(payload: Payload, settings: AiBudgetSettings, runs?: AgentRun[], period = periodOf(new Date().toISOString())) {
  const [runDocs, events] = await Promise.all([
    runs ?? payload.find({ ...readOptions, collection: 'agent-runs' }).then(result => result.docs as AgentRun[]),
    payload.find({ ...readOptions, collection: 'ai-usage-events' }).then(result => result.docs as AiUsageEvent[]),
  ])
  return { ...aiSpend(runDocs, events, period), ...settings, pendingUsd: runDocs.reduce((sum, run) => {
    if (run.status !== 'running' || periodOf(run.createdAt) !== period || !knownUsd(run.reservedCostUsd)) return sum
    return sum + Math.max(0, run.reservedCostUsd - (knownUsd(run.remoteCostUsd) ? run.remoteCostUsd : 0))
  }, 0) }
}

export async function enforceStudioAiBudget(payload: Payload, rawSettings: unknown, reservation: number, runs?: AgentRun[], publicChat = false, period?: string) {
  const settings = aiBudgetSchema.parse(rawSettings)
  if (!settings.aiHardStop || settings.monthlyAiBudgetUsd === 0) return
  // This is a best-effort check, not an atomic reservation with admission or provider execution.
  const spend = await studioSpend(payload, settings, runs, period)
  if (exceedsUsdLimit(settings.monthlyAiBudgetUsd, spend.usd, spend.pendingUsd + reservation)) {
    throw new APIError(publicChat
      ? 'Trợ lý của shop đang tạm nghỉ. Bạn vui lòng liên hệ trực tiếp với shop để được hỗ trợ nhé.'
      : 'Chi phí AI đã chạm hoặc sẽ vượt trần Studio tháng này.', 429)
  }
}
