import { z } from 'zod'
import type { McpConnection } from '@/workos/lib/workforce'
export const firecrawlId = 'api-firecrawl'
const specs = [
  { name: 'web_search', description: 'Tìm thông tin và nguồn web công khai', schema: z.object({ query: z.string().trim().min(2).max(500) }), path: 'search' },
  { name: 'web_scrape', description: 'Đọc nội dung trang web công khai', schema: z.object({ url: z.string().url().max(2000) }), path: 'scrape' },
  { name: 'web_map', description: 'Tìm các trang trong website công khai', schema: z.object({ url: z.string().url().max(2000) }), path: 'map' },
]
export function firecrawlConnection(): McpConnection | undefined {
  if (!process.env.FIRECRAWL_API_KEY || !process.env.LOVABLE_API_KEY) return undefined
  return { id: firecrawlId, ownerId: 'studio', name: 'Firecrawl · API web', url: 'https://connector-gateway.lovable.dev/firecrawl/v2', state: 'ready', tools: specs.map(s => ({ name: s.name, description: s.description, readOnly: true })), hasToken: true, createdAt: '' }
}
export function firecrawlClient() {
  return {
    listTools: async () => ({ tools: specs.map(s => ({ name: s.name, description: s.description, inputSchema: { type: 'object' as const, properties: { [s.name === 'web_search' ? 'query' : 'url']: { type: 'string' } }, required: [s.name === 'web_search' ? 'query' : 'url'], additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false } })) }),
    close: async () => undefined,
    callTool: async ({ name, arguments: args }: { name: string; arguments: Record<string, unknown> }) => {
      const spec = specs.find(s => s.name === name)
      if (!spec) throw new Error('Công cụ API không tồn tại.')
      const parsed = spec.schema.parse(args)
      if ('url' in parsed) {
        const { checkedRuntimeUrl } = await import('@/workos/lib/runtime-config')
        const { verifyRuntimeHost } = await import('./runtime-network.server')
        await verifyRuntimeHost(checkedRuntimeUrl(parsed.url))
      }
      const key = process.env.FIRECRAWL_API_KEY; const auth = process.env.LOVABLE_API_KEY
      if (!key || !auth) throw new Error('Chưa cấp kết nối Firecrawl.')
      const body = name === 'web_search' ? { ...parsed, limit: 3 } : name === 'web_scrape' ? { ...parsed, formats: ['markdown'], onlyMainContent: true } : { ...parsed, limit: 20 }
      const res = await fetch(`https://connector-gateway.lovable.dev/firecrawl/v2/${spec.path}`, { method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${auth}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok) throw new Error(`Firecrawl ${res.status}: ${(await res.text()).slice(0,1000)}`)
      const result = await res.json() as { success?: boolean; error?: string; creditsUsed?: number; data?: unknown; links?: unknown }
      if (result.success === false) throw new Error(result.error || 'Firecrawl không hoàn tất yêu cầu.')
      return { isError: false, content: [{ type: 'text' as const, text: JSON.stringify({ data: result.data, links: result.links, firecrawlCreditsUsed: result.creditsUsed ?? null, lovableCreditEstimate: typeof result.creditsUsed === 'number' ? { standard: result.creditsUsed * .004, business: result.creditsUsed * .002 } : null }).slice(0,18000) }] }
    },
  }
}
