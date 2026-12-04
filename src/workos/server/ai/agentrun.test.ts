import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeConfig } from '@/workos/lib/modules'
import { agentRunMaxCost, agentRunText } from './agentrun.server'
import { executeExternalRuntime, probeRuntime, stopExternalRuntime } from './external-runtime.server'
import { moduleAI } from './module-ai.server'

const mocks = vi.hoisted(() => ({ host: vi.fn(), token: vi.fn(), generate: vi.fn(), responses: vi.fn(), findGlobal: vi.fn(), find: vi.fn() }))
vi.mock('./runtime-network.server', () => ({ verifyRuntimeHost: mocks.host }))
vi.mock('./runtime-credentials.server', () => ({ storedRuntimeToken: mocks.token }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => ({ findGlobal: mocks.findGlobal, find: mocks.find }) }))
vi.mock('./responses.ts', () => ({ createResponsesCall: mocks.responses }))
vi.mock('ai', () => ({ generateText: mocks.generate, stepCountIs: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => ({ getRequest: vi.fn() }))

const runtime: RuntimeConfig = { id: 'runtime', name: 'AgentRun', kind: 'agentrun', status: 'connected', createdAt: '2026-12-04' }
const input = { instructions: 'Review safely', prompt: 'Write a brief', remoteAgentId: 'agent-1', runId: 'local-run' }
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
let send: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.resetAllMocks()
  for (const key of ['LOVABLE_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'AI_API_KEY', 'AI_GATEWAY_URL', 'OPENAI_BASE_URL', 'AGENTRUN_BASE_URL', 'AGENTRUN_MAX_COST_USD']) vi.stubEnv(key, '')
  vi.stubEnv('AGENTRUN_API_KEY', 'fixture-secret')
  vi.stubEnv('AGENTRUN_AGENT_ID', 'agent-1')
  mocks.host.mockResolvedValue(undefined)
  mocks.findGlobal.mockResolvedValue({ aiEnabled: true })
  mocks.find.mockResolvedValue({ docs: [] })
  send = vi.fn()
  vi.stubGlobal('fetch', send)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('AgentRun Cloud', () => {
  it('probes inventory and confirms agent identity without running inference', async () => {
    send.mockResolvedValue(json({ agents: [{ agent_id: 'agent-1' }] }))
    expect((await probeRuntime(runtime, undefined, 'agent-1')).ok).toBe(true)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toBe('https://api.agentrun.ai/v2/agents')
    expect(send.mock.calls[0][1].headers.Authorization === 'Bearer fixture-secret').toBe(true)
  })
  it('rejects missing agents, malformed inventory, and 401 without exposing credentials', async () => {
    send.mockResolvedValueOnce(json({ data: [{ id: 'different' }] })).mockResolvedValueOnce(json({ data: [{}] })).mockResolvedValueOnce(json({ error: 'fixture-secret' }, 401))
    for (let i = 0; i < 3; i++) {
      const result = await probeRuntime(runtime, undefined, 'agent-1')
      expect(result.ok).toBe(false)
      expect(JSON.stringify(result).includes('fixture-secret')).toBe(false)
    }
  })
  it('uses encrypted stored tokens, screens hosts, and refuses redirects', async () => {
    mocks.token.mockResolvedValue('stored-fixture')
    send.mockResolvedValue(new Response(null, { status: 302, headers: { Location: 'https://elsewhere.test' } }))
    const result = await probeRuntime({ ...runtime, gatewayUrl: 'https://gateway.test', hasToken: true })
    expect(result.ok).toBe(false)
    expect(mocks.host).toHaveBeenCalledWith('https://gateway.test')
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][1].redirect).toBe('manual')
    expect(JSON.stringify(result).includes('stored-fixture')).toBe(false)
  })
  it('creates once, polls with backoff, and returns remote ID, text and USD cost', async () => {
    vi.useFakeTimers()
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(json({ status: 'working' })).mockResolvedValueOnce(json({ status: 'completed', result: { text: 'Real output' }, cost: 0.12 }))
    const onRemoteRun = vi.fn().mockResolvedValue(undefined)
    const promise = executeExternalRuntime(runtime, { ...input, onRemoteRun }, async () => true)
    await vi.advanceTimersByTimeAsync(1000)
    const result = await promise
    expect(result).toMatchObject({ text: 'Real output', runId: 'remote-1', remoteCostUsd: 0.12 })
    const body = JSON.parse(send.mock.calls[0][1].body)
    expect(body.max_cost_usd).toBe(1); expect(body.effort).toBe('low')
    expect(body.input.content).toBe('SYSTEM:\nReview safely\n\nUSER:\nWrite a brief')
    expect(onRemoteRun).toHaveBeenCalledWith('remote-1', 0.12)
    expect(send.mock.calls.filter(c => c[1].method === 'POST')).toHaveLength(1)
  })
  it.each(['failed', 'cancelled'])('rejects terminal %s without replay or redundant cancellation', async status => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(json({ status, result: 'fixture-secret' }))
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow('Remote run ID: remote-1')
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('explains 402 credit reservation failure and never retries', async () => {
    send.mockResolvedValue(json({ error: { code: 'insufficient_credits', message: 'fixture-secret' } }, 402))
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow('không đủ credit')
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('never sends work already canceled', async () => {
    await expect(executeExternalRuntime(runtime, input, async () => false)).rejects.toThrow('đã bị dừng')
    expect(send).not.toHaveBeenCalled()
  })
  it('cancels the remote run when active becomes false', async () => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(new Response(null, { status: 204 }))
    const active = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
    await expect(executeExternalRuntime(runtime, input, active)).rejects.toThrow('đã bị dừng')
    expect(send.mock.calls[1][0]).toBe('https://api.agentrun.ai/v2/runs/remote-1/cancel')
  })
  it('times out, cancels, and reports the remote ID instead of claiming completion', async () => {
    vi.useFakeTimers()
    send.mockImplementation(async (url: string) => url.endsWith('/cancel') ? new Response(null, { status: 204 }) : url.endsWith('/runs') ? json({ run_id: 'remote-1' }) : json({ status: 'working' }))
    const result = executeExternalRuntime(runtime, input, async () => true).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(111000)
    const error = await result
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('110 giây')
    expect((error as Error).message).toContain('remote-1')
    expect(send.mock.calls.at(-1)?.[0]).toBe('https://api.agentrun.ai/v2/runs/remote-1/cancel')
  })
  it('reports uncertain cancellation and never leaks transport errors', async () => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockRejectedValue(new Error('fixture-secret'))
    const error = await executeExternalRuntime(runtime, input, async () => true).catch((e: unknown) => e)
    expect((error as Error).message).toContain('Chưa xác nhận hủy')
    expect((error as Error).message.includes('fixture-secret')).toBe(false)
  })
  it('cancels input_required instead of treating it as completed', async () => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(json({ status: 'input_required' })).mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow('cần trả lời bổ sung')
    expect(send.mock.calls.at(-1)?.[0]).toContain('/remote-1/cancel')
  })
  it('stops by remote run ID, never by agent ID', async () => {
    expect(await stopExternalRuntime(runtime, 'agent-1')).toBe(false)
    expect(send).not.toHaveBeenCalled()
    send.mockResolvedValue(new Response(null, { status: 204 }))
    expect(await stopExternalRuntime(runtime, 'agent-1', 'remote-1')).toBe(true)
    expect(send.mock.calls[0][0]).toContain('/runs/remote-1/cancel')
  })
  it('rejects malformed completed results and never stores object stringification', async () => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(json({ status: 'completed', result: { unexpected: 'value' } }))
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow('không có kết quả văn bản hợp lệ')
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('never sends the deployment key to a per-runtime host without its own token', async () => {
    expect((await probeRuntime({ ...runtime, gatewayUrl: 'https://gateway.test' })).ok).toBe(false)
    expect(send).not.toHaveBeenCalled()
  })
  it('handles object results without unsafe stringification', () => {
    expect(agentRunText(' done ')).toBe('done')
    expect(agentRunText({ content: 'done' })).toBe('done')
    expect(agentRunText({ output: null, final_answer: ' Cà phê muối ' })).toBe('Cà phê muối')
    for (const value of [null, [], { text: {} }, { unexpected: 'value' }, 1]) expect(agentRunText(value)).toBe('')
  })
  it('defaults and clamps the per-run reservation', () => {
    vi.stubEnv('AGENTRUN_MAX_COST_USD', 'invalid'); expect(agentRunMaxCost()).toBe(1)
    vi.stubEnv('AGENTRUN_MAX_COST_USD', ''); expect(agentRunMaxCost()).toBe(1)
    vi.stubEnv('AGENTRUN_MAX_COST_USD', '0'); expect(agentRunMaxCost()).toBe(1)
    vi.stubEnv('AGENTRUN_MAX_COST_USD', '9'); expect(agentRunMaxCost()).toBe(5)
  })
})

describe('Studio text AI provider selection', () => {
  it('selects AgentRun when only AgentRun credentials exist', async () => {
    send.mockResolvedValueOnce(json({ run_id: 'remote-1' })).mockResolvedValueOnce(json({ status: 'completed', result: 'Studio text' }))
    expect((await moduleAI({ instructions: 'System', prompt: 'User' })).text).toBe('Studio text')
    expect(mocks.generate).not.toHaveBeenCalled()
    expect(mocks.responses).not.toHaveBeenCalled()
  })
  it('keeps the existing OpenAI path ahead of AgentRun', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'old-provider-fixture')
    mocks.responses.mockReturnValue({ result: { output: Promise.resolve({ text: 'OpenAI' }), response: Promise.resolve({}), totalUsage: Promise.resolve({ totalTokens: 3 }) } })
    expect((await moduleAI({ instructions: 'System', prompt: 'User' })).text).toBe('OpenAI')
    expect(send).not.toHaveBeenCalled()
  })
  it('does not fall back or retry an AgentRun denial', async () => {
    send.mockResolvedValue(json({ message: 'fixture-secret' }, 402))
    await expect(moduleAI({ instructions: 'System', prompt: 'User' })).rejects.toThrow('không đủ credit')
    expect(send).toHaveBeenCalledTimes(1)
    expect(mocks.responses).not.toHaveBeenCalled()
  })
  it('honors disabled AI before dispatch', async () => {
    mocks.findGlobal.mockResolvedValue({ aiEnabled: false })
    await expect(moduleAI({ instructions: 'System', prompt: 'User' })).rejects.toThrow('AI đang tắt')
    expect(send).not.toHaveBeenCalled()
  })
})
