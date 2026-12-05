import { executeAgentRun } from './agentrun.server'
import { getRequest } from '@tanstack/react-start/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText, stepCountIs, type ToolSet } from 'ai'
import { createResponsesCall } from './responses.ts'
import { getPayloadClient } from '@/workos/lib/payload'
import { estimatedCreditCost, type AgentCost } from '@/workos/lib/agent-costs'

export function resolveStudioAiConfig() {
  const lovableKey = process.env['LOVABLE_API_KEY']?.trim()
  const openaiKey = process.env['OPENAI_API_KEY']?.trim()
  const geminiKey = process.env['GEMINI_API_KEY']?.trim()
  const genericKey = process.env['AI_API_KEY']?.trim()
  const apiKey = lovableKey || openaiKey || geminiKey || genericKey || ''
  if (!apiKey) return null

  const isLovable = Boolean(lovableKey)
  const isGemini = !isLovable && !openaiKey && Boolean(geminiKey)
  const baseURL =
    process.env['AI_GATEWAY_URL']?.trim() ||
    process.env['OPENAI_BASE_URL']?.trim() ||
    (isLovable
      ? 'https://ai.gateway.lovable.dev/v1'
      : isGemini
        ? 'https://generativelanguage.googleapis.com/v1beta/openai'
        : 'https://api.openai.com/v1')
  const model =
    process.env['AI_MODEL']?.trim() ||
    (isLovable ? 'openai/gpt-6-astra' : isGemini ? 'gemini-2.5-flash' : 'gpt-4o-mini')
  const useChatCompletions = isGemini || Boolean(process.env['AI_GATEWAY_URL'] && !isLovable)
  return { apiKey, isLovable, isGemini, baseURL, model, useChatCompletions }
}

// AI access blocks are persisted; a new process or public chat cannot bypass them.
export async function moduleAI(input: { instructions: string; prompt: string; model?: string; tools?: ToolSet }) {
  const payload = await getPayloadClient()
  const settings = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true })
  if (settings.aiEnabled === false) throw new Error('AI đang tắt trong Cài đặt Studio.')
  const states = await payload.find({ collection: 'ai-access-state', where: { id: { equals: 'gateway-access' } }, overrideAccess: true, depth: 0, limit: 1 })
  const state = states.docs[0] as { paused?: boolean; message?: string } | undefined
  if (state?.paused) throw new Error(state.message || 'AI đang tạm dừng. Admin cần kiểm tra quyền sử dụng AI.')
  const cfg = resolveStudioAiConfig()
  if (!cfg && process.env.AGENTRUN_API_KEY?.trim() && process.env.AGENTRUN_AGENT_ID?.trim()) {
    if (input.tools && Object.keys(input.tools).length) throw new Error('AgentRun chỉ hỗ trợ văn bản; công cụ Studio cần runtime hỗ trợ tool calling.')
    return executeAgentRun({ agentId: process.env.AGENTRUN_AGENT_ID.trim(), instructions: input.instructions, prompt: input.prompt })
  }
  if (!cfg) throw new Error('Studio chưa cấu hình khóa AI (OPENAI_API_KEY / GEMINI_API_KEY).')
  const { apiKey, isLovable, baseURL, useChatCompletions } = cfg
  const model = input.model || cfg.model
  try {
    if (useChatCompletions) {
      const provider = createOpenAI({ baseURL, apiKey })
      const res = await generateText({
        model: provider.chat(model),
        system: input.instructions,
        prompt: input.prompt,
        ...(input.tools ? { tools: input.tools, stopWhen: stepCountIs(20) } : {}),
        maxRetries: 0,
      })
      if (!res.text.trim()) throw new Error('AI không trả lời nội dung này.')
      const u = res.totalUsage
      return {
        text: res.text,
        cost: undefined,
        runId: '',
        usage: typeof u?.totalTokens === 'number' ? { source: 'provider' as const, inputTokens: u.inputTokens, outputTokens: u.outputTokens, totalTokens: u.totalTokens } : undefined,
      }
    }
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