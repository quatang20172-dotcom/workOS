import { getRequest } from '@tanstack/react-start/server'
import { createResponsesCall } from './responses.ts'
import { getPayloadClient } from '@/workos/lib/payload'
import type { ToolSet } from 'ai'
import { estimatedCreditCost, type AgentCost } from '@/workos/lib/agent-costs'

// AI access blocks are persisted; a new process or public chat cannot bypass them.
export async function moduleAI(input: { instructions: string; prompt: string; tools?: ToolSet }) {
  const payload = await getPayloadClient()
  const settings = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true })
  if (settings.aiEnabled === false) throw new Error('AI đang tắt trong Cài đặt Studio.')
  const states = await payload.find({ collection: 'ai-access-state', where: { id: { equals: 'gateway-access' } }, overrideAccess: true, depth: 0, limit: 1 })
  const state = states.docs[0] as { paused?: boolean; message?: string } | undefined
  if (state?.paused) throw new Error(state.message || 'AI đang tạm dừng. Admin cần kiểm tra quyền sử dụng AI.')
  const apiKey = process.env['LOVABLE_API_KEY'] || process.env['OPENAI_API_KEY'] || process.env['AI_API_KEY']
  if (!apiKey) throw new Error('Studio chưa cấu hình AI.')
  const isLovable = Boolean(process.env['LOVABLE_API_KEY'])
  const baseURL = process.env['AI_GATEWAY_URL'] || process.env['OPENAI_BASE_URL'] || (isLovable ? 'https://ai.gateway.lovable.dev/v1' : 'https://api.openai.com/v1')
  const model = process.env['AI_MODEL'] || (isLovable ? 'openai/gpt-6-astra' : 'gpt-4o-mini')
  try {
    const call = createResponsesCall(getRequest(), { baseURL, apiKey, model }, [{ role: 'user', content: input.prompt }], input.instructions, input.tools)
    let text: string
    try { text = (await call.result.output).text }
    catch (error) { throw call.getError() ?? error }
    if (!text.trim()) throw new Error('AI không trả lời nội dung này.')
    const response = await call.result.response
    const usage = await call.result.totalUsage
    let cost: AgentCost | undefined
    if (isLovable) {
      try {
        const catalogResponse = await fetch('https://ai.gateway.lovable.dev/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } })
        if (catalogResponse.ok) {
          type Tier = { cost: string; min: number; max?: number }
          const catalog = await catalogResponse.json() as { workspace_models?: string; data: { id: string; pricing?: { cost_currency: string; input: { text: { tiers: Tier[]; cache_read?: { tiers: Tier[] } } }; output: { text: { tiers: Tier[] } } } }[] }
          const pricing = catalog.data.find(m => m.id === model)?.pricing
          const steps = await call.result.steps
          if (pricing?.cost_currency === 'credits' && !catalog.workspace_models?.startsWith('public_only')) {
            let credits = 0; let complete = true
            for (const step of steps) {
              const u = step.usage
              if (typeof u.inputTokens !== 'number' || typeof u.outputTokens !== 'number') { complete = false; break }
              const inputTokens = u.inputTokens
              const rate = (tiers: Tier[] | undefined) => Number(tiers?.find(t => inputTokens >= t.min && (t.max === undefined || inputTokens < t.max))?.cost)
              const inputRate = rate(pricing.input.text.tiers); const outputRate = rate(pricing.output.text.tiers); const cacheRate = rate(pricing.input.text.cache_read?.tiers)
              const cached = u.inputTokenDetails?.cacheReadTokens ?? 0
              if (![inputRate, outputRate, ...(cached ? [cacheRate] : [])].every(Number.isFinite)) { complete = false; break }
              credits += estimatedCreditCost([{ input: u.inputTokens, output: u.outputTokens, cached }], inputRate, outputRate, cached ? cacheRate : 0)
            }
            if (complete) cost = { credits, source: 'estimated', model, at: new Date().toISOString() }
          }
        }
      } catch { /* Cost unavailable must never undo completed work. */ }
    }
    return { text, cost, runId: response.headers?.['x-lovable-aig-run-id'] ?? '', usage: typeof usage.totalTokens === 'number' ? { source: 'provider' as const, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens } : undefined }
  } catch (error) {
    const err = error as { statusCode?: number; responseBody?: string; message?: string }
    let message = err.message || 'Không nhận được kết quả AI.'
    if (err.responseBody) { try { const body = JSON.parse(err.responseBody); message = body.error?.message ?? body.message ?? message } catch { /* retain safe SDK message */ } }
    if (err.statusCode === 402 || err.statusCode === 403) {
      const doc = { id: 'gateway-access', paused: true, message, status: err.statusCode, updatedAt: new Date().toISOString() }
      if (state) await payload.update({ collection: 'ai-access-state', id: 'gateway-access', data: doc, overrideAccess: true })
      else await payload.create({ collection: 'ai-access-state', data: doc, overrideAccess: true })
    }
    throw new Error(message)
  }
}