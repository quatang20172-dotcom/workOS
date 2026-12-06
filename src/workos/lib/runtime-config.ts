import { z } from 'zod'

export const runtimeKinds = ['lovable', 'agentrun', 'openclaw', 'hermes', 'codex', 'claude-code', 'clawboo-native'] as const
export type RuntimeKind = typeof runtimeKinds[number]
export const runtimeLabels: Record<RuntimeKind, string> = { lovable: 'Lovable AI', agentrun: 'AgentRun Cloud', openclaw: 'OpenClaw', hermes: 'Hermes · Clawboo', codex: 'Codex · Clawboo', 'claude-code': 'Claude Code · Clawboo', 'clawboo-native': 'Clawboo Native' }
export const endpointSchema = z.string().trim().max(300).refine(value => value.startsWith('/') && !value.includes('..') && !/[?#\\\r\n]/.test(value) && !value.startsWith('//'), 'Endpoint phải là đường dẫn bắt đầu bằng /, không chứa tham số.')
export const runtimeInput = z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(160), kind: z.enum(runtimeKinds).default('lovable'), gatewayUrl: z.string().trim().max(1000).optional(), port: z.number().int().min(1).max(65535).optional(), endpoint: endpointSchema.optional(), testEndpoint: endpointSchema.optional(), token: z.string().max(16000).refine(v => !/[\r\n]/.test(v), 'Khóa không được chứa xuống dòng.').optional() }).superRefine((data, ctx) => {
  if (data.kind !== 'lovable' && data.kind !== 'agentrun' && !data.gatewayUrl) ctx.addIssue({ code: 'custom', path: ['gatewayUrl'], message: 'Nhập URL Gateway cho runtime ngoài.' })
  if (data.gatewayUrl) { try { checkedRuntimeUrl(data.gatewayUrl) } catch { ctx.addIssue({ code: 'custom', path: ['gatewayUrl'], message: 'Nhập URL HTTPS công khai, không dùng localhost hoặc địa chỉ mạng nội bộ.' }) } }
})
export function runtimeBinding(kind: RuntimeKind) { return kind === 'agentrun' ? { url: 'AGENTRUN_BASE_URL', token: 'AGENTRUN_API_KEY' } : kind === 'openclaw' ? { url: 'OPENCLAW_BASE_URL', token: 'OPENCLAW_GATEWAY_TOKEN' } : { url: 'CLAWBOO_BASE_URL', token: 'CLAWBOO_ACCESS_TOKEN' } }
export function checkedRuntimeUrl(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Kết nối cần địa chỉ HTTPS riêng, không chứa mật khẩu hoặc tham số.')
  if (url.hostname === 'localhost' || !url.hostname.includes('.') || /(?:\.local|\.internal|\.localhost)$/.test(url.hostname) || url.hostname.startsWith('[') || /^\d+(?:\.\d+){3}$/.test(url.hostname)) throw new Error('Dùng tên miền HTTPS có thể truy cập từ Studio, không dùng địa chỉ mạng nội bộ.')
  return url.href.replace(/\/$/, '')
}
export function runtimeAddress(config: { gatewayUrl: string; port?: number }) { const url = new URL(checkedRuntimeUrl(config.gatewayUrl)); if (config.port) url.port = String(config.port); return url.href.replace(/\/$/, '') }
export const agentPurposes = ['planning', 'writing', 'quality'] as const
export const remoteAgentIdSchema = z.string().trim().max(160).refine(v => v === '' || /^[a-zA-Z0-9_-]+$/.test(v), 'ID agent chỉ gồm chữ, số, - và _.')
export const agentInput = z.object({ monthlyCostLimitUsd: z.number({ invalid_type_error: 'Nhập hạn mức agent từ 0 đến 10.000 USD.' }).finite('Hạn mức agent phải là số hữu hạn.').min(0, 'Hạn mức agent không được âm.').max(10_000, 'Hạn mức agent tối đa 10.000 USD.').optional(), description: z.string().trim().max(2000).default(''), model: z.string().trim().max(160).regex(/^[a-zA-Z0-9_./:-]*$/).default(''), monthlyBudgetUsd: z.number().finite().min(0).max(1000000).default(0), runBudgetUsd: z.number().finite().min(0).max(100000).default(0), id: z.string().optional(), name: z.string().trim().min(2).max(160), role: z.string().trim().max(160).default(''), remoteAgentId: remoteAgentIdSchema.default(''), instructions: z.string().trim().min(1).max(20000), skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]), runtime: z.string().min(1), enabled: z.boolean().default(true), purpose: z.enum(agentPurposes).default('planning'), monthlyRunLimit: z.number().int().min(0).max(100000).default(0), monthlyTokenLimit: z.number().int().min(0).max(1000000000).default(0) })
/** External runtimes need the agent's own remote ID; Lovable AI runs by prompt only. */
export function agentNeedsRemoteId(kind: RuntimeKind) { return kind !== 'lovable' }
