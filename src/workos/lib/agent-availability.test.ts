import { describe, expect, it } from 'vitest'
import { agentBlockReason, runnableAgents, stepPurpose, workflowStepAgent } from './agent-availability'

const runtimes = [{ id: 'gw', name: 'AI Studio Gateway', status: 'paused' as const }, { id: 'ar', name: 'AgentRun Cloud', status: 'connected' as const }]
const agents = [
  { id: 'minh', name: 'Minh', enabled: true, runtime: 'gw', purpose: 'planning' as const, role: 'Kiến trúc sư Landing Page' },
  { id: 'plan', name: 'Lập kế hoạch', enabled: true, runtime: 'ar', purpose: 'planning' as const },
  { id: 'write', name: 'Viết nội dung', enabled: true, runtime: 'ar', purpose: 'writing' as const },
  { id: 'qc', name: 'QA bot', enabled: true, runtime: 'ar', purpose: 'quality' as const },
  { id: 'off', name: 'Off', enabled: false, runtime: 'ar', purpose: 'writing' as const },
]

describe('agent availability', () => {
  it('keeps only enabled agents on a connected runtime', () => {
    expect(runnableAgents(agents, runtimes).map(a => a.id)).toEqual(['plan', 'write', 'qc'])
  })
  it('binds an unassigned Studio step by name, then by purpose, never to a paused runtime', () => {
    expect(workflowStepAgent({ name: 'Lập kế hoạch' }, agents, runtimes)?.id).toBe('plan')
    expect(workflowStepAgent({ name: 'Viết nội dung' }, agents, runtimes)?.id).toBe('write')
    expect(workflowStepAgent({ name: 'Kiểm tra chất lượng' }, agents, runtimes)?.id).toBe('qc')
    expect(workflowStepAgent({ name: 'Lập kế hoạch' }, agents.filter(a => a.id !== 'plan'), runtimes)).toBeUndefined()
  })
  it('respects an explicit step assignment', () => {
    expect(workflowStepAgent({ name: 'Lập kế hoạch', agentId: 'minh' }, agents, runtimes)?.id).toBe('minh')
  })
  it('maps step names to purposes', () => {
    expect(stepPurpose('Kiểm tra chất lượng')).toBe('quality')
    expect(stepPurpose('Lập kế hoạch')).toBe('planning')
    expect(stepPurpose('Viết nội dung')).toBe('writing')
  })
  it('names what blocks a run', () => {
    expect(agentBlockReason(undefined, undefined)).toMatch(/Chưa có trợ lý/)
    expect(agentBlockReason(agents[4], runtimes[1])).toMatch(/Off đang tắt/)
    expect(agentBlockReason(agents[0], runtimes[0])).toBe('Runtime AI Studio Gateway của trợ lý Minh đang dừng hoặc chưa kết nối. Chọn trợ lý khác hoặc bật runtime tại Kết nối.')
    expect(agentBlockReason(agents[1], runtimes[1])).toBeNull()
  })
})
