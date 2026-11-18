import { z } from 'zod'
import { checkedRuntimeUrl } from './runtime-config'

export type WorkRequest = { id: string; customer: string; conversation: string; title: string; brief: string; service?: string; serviceName?: string; status: 'requested' | 'assigned' | 'running' | 'review' | 'revision' | 'approved' | 'delivered' | 'failed'; agent?: string; run?: string; output?: string; guidance: { actor: string; text: string; at: string }[]; createdAt: string; updatedAt?: string; approvedBy?: string; approvedAt?: string; error?: string }
export type McpConnection = { id: string; ownerId: string; name: string; url: string; state: 'ready' | 'failed'; tools: { name: string; description: string; readOnly: boolean }[]; hasToken: boolean; createdAt: string; updatedAt?: string }
export type AgentSkill = { id: string; name: string; instructions: string; agents: string[]; enabled: boolean; createdBy: string; createdAt: string }
export type ToolGrant = { id: string; agent: string; connection: string; tool: string; mode: 'read' | 'approval'; enabled: boolean; createdBy: string }
export type ToolCall = { id: string; run: string; agent: string; connection: string; tool: string; arguments: Record<string, unknown>; status: 'pending' | 'approved' | 'running' | 'completed' | 'failed' | 'denied'; result?: string; error?: string; approvedBy?: string; createdAt: string; updatedAt?: string }
export type WorkforceSnapshot = { requests: WorkRequest[]; connections: McpConnection[]; skills: AgentSkill[]; grants: ToolGrant[]; calls: ToolCall[]; canManage: boolean; canRun: boolean; canReview: boolean }
export const connectionInput = z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(160), url: z.string().trim().max(1000).refine(v => { try { checkedRuntimeUrl(v); return true } catch { return false } }, 'Nhập URL MCP HTTPS công khai.'), token: z.string().max(16000).refine(v => !/[\r\n]/.test(v)).optional() })
export function customerWorkView(task: WorkRequest): WorkRequest {
  return { id: task.id, customer: task.customer, conversation: task.conversation, title: task.title, brief: task.brief, status: task.status, guidance: [], createdAt: task.createdAt, output: task.status === 'delivered' ? task.output : undefined }
}
export function sameToolArguments(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.entries(v).sort(([a],[b]) => a.localeCompare(b)).map(([k,x]) => `${JSON.stringify(k)}:${stable(x)}`).join(',')}}` : JSON.stringify(v)
  return stable(a) === stable(b)
}
export function canExecuteTool(grant: ToolGrant | undefined, readOnly: boolean, approval?: ToolCall) {
  return Boolean(grant?.enabled && (grant.mode === 'read' && readOnly || approval?.status === 'approved' && approval.approvedBy))
}
export function matchesToolQuery(tool: { name: string; description: string }, query: string) {
  const terms = query.toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(Boolean)
  const text = `${tool.name} ${tool.description}`.toLowerCase()
  return !terms.length || terms.some(term => text.includes(term))
}
