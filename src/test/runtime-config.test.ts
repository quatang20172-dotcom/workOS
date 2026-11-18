import { describe, it, expect } from 'vitest'
import { agentInput, agentNeedsRemoteId, checkedRuntimeUrl, runtimeAddress, runtimeBinding, runtimeInput, runtimeKinds } from '@/workos/lib/runtime-config'

describe('External runtime configuration', () => {
  it('supports OpenClaw and Hermes independently of Lovable', () => { expect(runtimeKinds).toContain('openclaw'); expect(runtimeKinds).toContain('hermes') })
  it('preserves existing Lovable runtime inputs', () => expect(runtimeInput.parse({ name: 'Studio' }).kind).toBe('lovable'))
  it('runtime config carries no agent identity', () => { expect(runtimeInput.parse({ name: 'Hermes', kind: 'hermes', gatewayUrl: 'https://gw.test' })).not.toHaveProperty('remoteAgentId'); expect(runtimeInput.safeParse({ name: 'Hermes', kind: 'hermes' }).success).toBe(false) })
  it('agent owns its remote ID, role and skills', () => { const a = agentInput.parse({ name: 'Writer', role: 'Biên tập', remoteAgentId: 'worker-1', skills: ['SEO'], instructions: 'x', runtime: 'r1' }); expect(a.remoteAgentId).toBe('worker-1'); expect(a.skills).toEqual(['SEO']); expect(agentNeedsRemoteId('openclaw')).toBe(true); expect(agentNeedsRemoteId('lovable')).toBe(false) })
  it('rejects agent path injection', () => expect(agentInput.safeParse({ name: 'OpenClaw', remoteAgentId: '../../admin', instructions: 'x', runtime: 'r1' }).success).toBe(false))
  it('binds Hermes to Clawboo and OpenClaw to its own gateway', () => { expect(runtimeBinding('hermes').token).toBe('CLAWBOO_ACCESS_TOKEN'); expect(runtimeBinding('openclaw').token).toBe('OPENCLAW_GATEWAY_TOKEN') })
  it('never accepts credentials in a runtime URL or plain HTTP', () => { for (const url of ['http://localhost:18790', 'https://user:pass@host.test', 'https://host.test?token=key']) expect(() => checkedRuntimeUrl(url)).toThrow(); expect(checkedRuntimeUrl('https://host.test/')).toBe('https://host.test') })
  it('uses the configured Gateway port and base path', () => expect(runtimeAddress({ gatewayUrl: 'https://gateway.test/proxy', port: 18789 })).toBe('https://gateway.test:18789/proxy'))
  it('accepts configured API endpoints but rejects redirects and traversal paths', () => { expect(runtimeInput.safeParse({ name: 'Studio', endpoint: '/proxy/v1/chat/completions', testEndpoint: '/proxy/v1/models' }).success).toBe(true); for (const endpoint of ['//evil.test', '/../admin', '/api?token=value']) expect(runtimeInput.safeParse({ name: 'Studio', endpoint }).success).toBe(false) })
  it('rejects invalid ports', () => { for (const port of [0, 65536, 1.5]) expect(runtimeInput.safeParse({ name: 'Studio', port }).success).toBe(false) })
  it('rejects loopback and private IP hosts', () => { for (const url of ['https://localhost', 'https://127.0.0.1', 'https://10.0.0.1', 'https://[::1]', 'https://host.local']) expect(() => checkedRuntimeUrl(url)).toThrow() })
})