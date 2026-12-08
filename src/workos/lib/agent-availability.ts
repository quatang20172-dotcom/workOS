import type { AgentConfig, RuntimeConfig } from './modules'

type AgentLike = Pick<AgentConfig, 'id' | 'name' | 'enabled' | 'runtime' | 'purpose'> & Partial<Pick<AgentConfig, 'role'>>
type RuntimeLike = Pick<RuntimeConfig, 'id' | 'status'>
const fold = (value: string) => value.trim().toLocaleLowerCase('vi-VN')

/** Agents a run can actually be admitted for: switched on and on a connected runtime. */
export function runnableAgents<A extends AgentLike>(agents: A[], runtimes: RuntimeLike[]): A[] {
  const connected = new Set(runtimes.filter(r => r.status === 'connected').map(r => r.id))
  return agents.filter(a => a.enabled && connected.has(a.runtime))
}

/** Purpose a workflow step name implies; used only when the step has no agent assigned. */
export function stepPurpose(stepName: string): AgentConfig['purpose'] {
  const name = fold(stepName)
  if (/kiểm tra|chất lượng|\bqc\b|\bqa\b|quality/.test(name)) return 'quality'
  if (/kế hoạch|plan/.test(name)) return 'planning'
  return 'writing'
}

/**
 * Agent for a workflow agent step. A step's own assignment wins; an unassigned step
 * (e.g. the built-in "Quy trình Studio") takes the runnable agent with the step's name,
 * then the runnable agent whose purpose the step name implies.
 */
export function workflowStepAgent<A extends AgentLike>(step: { name: string; agentId?: string }, agents: A[], runtimes: RuntimeLike[]): A | undefined {
  if (step.agentId) return agents.find(a => a.id === step.agentId)
  const runnable = runnableAgents(agents, runtimes)
  return runnable.find(a => fold(a.name) === fold(step.name)) ?? runnable.find(a => a.purpose === stepPurpose(step.name))
}

/** Plain reason a run would be refused, naming what an admin has to turn on. */
export function agentBlockReason(agent: AgentLike | undefined, runtime: (RuntimeLike & { name?: string }) | undefined): string | null {
  if (!agent) return 'Chưa có trợ lý AI cho bước này. Hãy chọn trợ lý hoặc gán agent cho bước trong Quy trình.'
  if (!agent.enabled) return `Trợ lý ${agent.name} đang tắt. Bật lại trong Trung tâm trợ lý AI.`
  if (!runtime) return `Trợ lý ${agent.name} chưa gắn runtime. Mở Cấu hình agent để chọn runtime.`
  if (runtime.status !== 'connected') return `Runtime ${runtime.name ?? ''} của trợ lý ${agent.name} đang dừng hoặc chưa kết nối. Chọn trợ lý khác hoặc bật runtime tại Kết nối.`.replace('Runtime  ', 'Runtime ')
  return null
}
