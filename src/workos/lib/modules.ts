import { exceedsUsdLimit } from './ai-budget'
import { z } from 'zod'
import { hasStaffPermission, type StaffPermission } from './staffPermissions'
import type { RuntimeKind } from './runtime-config'

export const serviceCodes = ['logo', 'post', 'video', 'landing'] as const
export const knowledgeKinds = ['profile', 'product', 'faq', 'scenario', 'limit'] as const
export const knowledgeSchema = z.object({ id: z.string(), kind: z.enum(knowledgeKinds), title: z.string().min(1).max(160), body: z.string().max(8000), status: z.enum(['approved', 'proposed', 'rejected']), source: z.enum(['customer', 'studio', 'ai']), updatedAt: z.string() })
export type Knowledge = z.infer<typeof knowledgeSchema>
export const termsSchema = z.object({ monthly: z.number().int().min(0), includedConversations: z.number().int().min(1), extraPerConversation: z.number().int().min(0), leadFee: z.number().int().min(0), note: z.string().max(2000) })
export type SalesTerms = z.infer<typeof termsSchema> & { version: string; acceptedAt?: string }
export type Lead = { id: string; name: string; phone: string; need: string; consentAt: string; status: 'new' | 'contacted' | 'won' | 'lost'; note: string; createdAt: string; assignee?: string }
export type ShopMember = { id: string; name: string; email: string; active: boolean; createdAt: string }
export type SalesWorkspace = { id: string; customer: string; name: string; tone: string; status: 'setup' | 'live' | 'paused'; knowledge: Knowledge[]; terms: SalesTerms | null; test: { passed: number; total: number; version: string; at: string } | null; webEnabled: boolean; conversations: number; monthlyConversations?: Record<string, number>; leads: Lead[]; help: { id: string; text: string; reply: string; createdAt: string }[]; team?: ShopMember[]; createdAt: string }
export type RuntimeConfig = { id: string; name: string; kind: RuntimeKind; /** @deprecated legacy: agent IDs now live on AgentConfig */ remoteAgentId?: string; gatewayUrl?: string; port?: number; endpoint?: string; testEndpoint?: string; hasToken?: boolean; status: 'connected' | 'paused' | 'disconnected'; createdAt: string; checkedAt?: string; connectionMessage?: string; latencyMs?: number; checks?: { ok: boolean; ms: number; at: string }[] }
export type AgentConfig = { monthlyCostLimitUsd?: number; description?: string; model?: string; monthlyBudgetUsd?: number; runBudgetUsd?: number; id: string; name: string; role?: string; remoteAgentId?: string; skills?: string[]; instructions: string; runtime: string; enabled: boolean; purpose: 'planning' | 'writing' | 'quality'; monthlyRunLimit?: number; monthlyTokenLimit?: number; promptHistory?: { instructions: string; at: string }[]; createdAt: string }
export type AgentRun = { bridge?: import('./agent-file-bridge').RunBridge; reservedCostUsd?: number; knowledgeSnapshot?: import('./knowledge').KnowledgeHit[]; citedSourceIds?: string[]; orderVersion?: number; agentVersion?: string; instructionsSnapshot?: string; versionLessons?: string[]; background?: boolean; remoteCostUsd?: number; cost?: import('./agent-costs').AgentCost; serviceName?: string; workRequest?: string; id: string; agent: string; agentName: string; actor: string; input: string; status: 'running' | 'completed' | 'failed' | 'canceled'; output: string; error: string; gatewayRunId: string; createdAt: string; completedAt?: string; remoteKey?: string; tokens?: number; usage?: { source: 'provider' | 'estimated'; inputTokens?: number; outputTokens?: number; totalTokens: number }; remoteStopped?: boolean; customer?: string; order?: string; memoryIds?: string[]; memorySnapshot?: { id: string; title: string; body: string }[] }
export type PartnerProfile = { id: string; userId: string; name: string; email: string; bio: string; skills: (typeof serviceCodes)[number][]; bank: string; portfolio: string; status: 'pending' | 'active' | 'suspended'; share: number; createdAt: string }
export type PartnerOffer = { orderCode?: string; brand?: import('./brand-kit').PartnerBrandView; id: string; title: string; brief: string; service: (typeof serviceCodes)[number]; budget: number; dueAt: string; status: 'open' | 'assigned' | 'delivered' | 'approved' | 'canceled'; partner: string; bids: { partner: string; name: string; note: string; days: number; at: string }[]; messages: { actor: string; name: string; text: string; at: string }[]; terms?: { share: number; amount: number; assignedAt: string }; deliveries?: { url: string; note: string; at: string; version: number }[]; delivery: { url: string; note: string; at: string } | null; rating: number; review: string; payout: { amount: number; status: 'pending' | 'paid'; reference: string; paidAt?: string } | null; createdAt: string }
export type ModuleAudit = { id: string; actor: string; text: string; createdAt: string }
export type DefaultStudioAi = 'lovable' | 'openai' | 'gemini' | 'agentrun-env' | 'none'
export type ModuleSnapshot = { defaultAi?: DefaultStudioAi; spend?: ReturnType<typeof import('./agent-costs').aiSpend> & import('./ai-budget').AiBudgetSettings & { usedPct: number | null; activeAlertPct: number | null; warningLevel: number }; agentDefaults?: Record<string, string>; agentSummaries?: Record<string, import('./agent-settings').AgentSummary>; runCostCapsUsd?: Record<string, number>; portal: 'staff' | 'customer' | 'partner' | 'agent'; userId: string; permissions: StaffPermission[]; runtimes: RuntimeConfig[]; agents: AgentConfig[]; runs: AgentRun[]; sales: SalesWorkspace[]; partners: PartnerProfile[]; offers: PartnerOffer[]; audit: ModuleAudit[]; usage?: Record<string, ReturnType<typeof agentUsage>> }
export type ModuleIdentity = { id: string; collection?: string; role?: string; permissions?: string[] | null; active?: boolean | null }
/** Rough token estimate (~4 chars per token) used for agent budgets when the runtime reports no usage. */
export const estimateTokens = (...texts: string[]) => Math.ceil(texts.join('').length / 4)
export function agentUsage(runs: AgentRun[], agentId: string, at = new Date()) {
  const start = new Date(at.getFullYear(), at.getMonth(), 1).getTime()
  const month = runs.filter(r => r.agent === agentId && Date.parse(r.createdAt) >= start && Date.parse(r.createdAt) <= at.getTime() && r.status !== 'canceled')
  const done = month.filter(r => r.status === 'completed' || r.status === 'failed')
  const ok = done.filter(r => r.status === 'completed').length
  const durations = month.flatMap(r => r.completedAt ? [Date.parse(r.completedAt) - Date.parse(r.createdAt)] : [])
  return { runs: month.length, tokens: month.reduce((a, r) => a + (r.usage?.totalTokens ?? r.tokens ?? 0), 0), successRate: done.length ? ok / done.length : null, avgMs: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null }
}
/** Returns a Vietnamese reason when the agent has used up its monthly run or token budget (0/undefined = unlimited). */
export function budgetBlock(agent: Pick<AgentConfig, 'monthlyRunLimit' | 'monthlyTokenLimit' | 'monthlyCostLimitUsd'>, usage: { runs: number; tokens: number; costUsd?: number; reservationUsd?: number }): string {
  if (agent.monthlyRunLimit && usage.runs >= agent.monthlyRunLimit) return `Agent đã dùng hết ${agent.monthlyRunLimit} lượt chạy tháng này.`
  if (agent.monthlyTokenLimit && usage.tokens >= agent.monthlyTokenLimit) return `Agent đã dùng hết hạn mức ${agent.monthlyTokenLimit.toLocaleString('vi-VN')} token tháng này.`
  if (exceedsUsdLimit(agent.monthlyCostLimitUsd ?? 0, usage.costUsd ?? 0, usage.reservationUsd)) return 'Agent đã chạm hoặc sẽ vượt hạn mức chi phí USD tháng này.'
  return ''
}
export function uptime(checks: { ok: boolean }[] = []) { return checks.length ? checks.filter(c => c.ok).length / checks.length : null }
export function canManageModules(user: ModuleIdentity | null, permission: StaffPermission) { return hasStaffPermission(user, permission) }
export function knowledgeVersion(knowledge: Knowledge[]): string { return JSON.stringify(knowledge.filter(k => k.status === 'approved').map(k => [k.id, k.title, k.body])) }
export function salesReady(sales: SalesWorkspace): boolean { return Boolean(sales.knowledge.some(k => k.status === 'approved' && k.body.trim()) && sales.test && sales.test.total > 0 && sales.test.passed / sales.test.total >= 0.8 && sales.test.version === knowledgeVersion(sales.knowledge) && sales.terms?.acceptedAt && sales.webEnabled) }
export function partnerCanSeeOffer(partner: PartnerProfile, offer: PartnerOffer) { return offer.partner === partner.id || offer.status === 'open' && partner.skills.includes(offer.service) }
export function publicOffer(offer: PartnerOffer, partner: PartnerProfile): PartnerOffer { return offer.partner === partner.id ? offer : { ...offer, orderCode: undefined, brand: undefined, bids: offer.bids.filter(b => b.partner === partner.id), messages: [], delivery: null, deliveries: [], terms: undefined, payout: null, review: '', rating: 0 } }
export function safeDeliveryUrl(value: string) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password } catch { return false } }
export const privateContact = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+84|0)(?:[\s.()-]*\d){9,10}/i/** Next lead goes to the active shop member with the fewest new leads (ties: earliest added). */
export function nextAssignee(team: ShopMember[] = [], leads: Lead[] = []): string | undefined {
  const active = team.filter(m => m.active)
  if (!active.length) return undefined
  const load = (m: ShopMember) => leads.filter(l => l.assignee === m.id && l.status === 'new').length
  return active.reduce((best, m) => load(m) < load(best) ? m : best).id
}
