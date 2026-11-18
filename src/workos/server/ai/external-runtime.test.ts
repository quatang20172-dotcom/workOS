import { afterEach, describe, expect, it, vi } from 'vitest'
import { executeExternalRuntime, probeRuntime } from './external-runtime.server'
import type { RuntimeConfig } from '@/workos/lib/modules'
import { isPublicRuntimeIp } from './runtime-network.server'
import { sealRuntimeToken, openRuntimeToken } from './runtime-credentials.server'
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: vi.fn() }))

const runtime: RuntimeConfig = { id: 'r1', name: 'OpenClaw', kind: 'openclaw', status: 'connected', createdAt: '2026-11-12' }
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
describe('Runtime dispatch', () => {
  it('rejects redirects without forwarding runtime credentials', async () => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: 'https://other.test' } }))
    vi.stubGlobal('fetch', send)
    expect((await probeRuntime(runtime)).ok).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][1].redirect).toBe('manual')
  })
  it.each([401, 403, 404, 429])('does not treat HTTP %s as a healthy gateway', async (status) => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })))
    expect((await probeRuntime(runtime)).ok).toBe(false)
  })
  it('rejects malformed inventory and an absent agent', async () => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('{"data":[{}]}')).mockResolvedValueOnce(new Response('{"data":[{"id":"openclaw/worker"}]}')))
    expect((await probeRuntime(runtime)).ok).toBe(false)
    expect((await probeRuntime(runtime, undefined, 'main')).ok).toBe(false)
  })
  it('rejects invalid content and negative provider usage instead of saving success', async () => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('{"choices":[{"message":{"content":{}}}]}')).mockResolvedValueOnce(new Response('{"choices":[{"message":{"content":"ok"}}],"usage":{"total_tokens":-1}}')))
    const input = { instructions: 'Review', prompt: 'Draft', runId: 'r', remoteAgentId: 'main' }
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow()
    await expect(executeExternalRuntime(runtime, input, async () => true)).rejects.toThrow()
  })
  it('does not dispatch canceled work', async () => {
    const send = vi.fn(); vi.stubGlobal('fetch', send)
    await expect(executeExternalRuntime(runtime, { instructions: 'Review', prompt: 'Draft', runId: 'r', remoteAgentId: 'main' }, async () => false)).rejects.toThrow()
    expect(send).not.toHaveBeenCalled()
  })
  it('encrypts tokens and binds them to one runtime', () => { vi.stubEnv('RUNTIME_CREDENTIAL_ENCRYPTION_KEY', 'test-only-encryption-key'); const ciphertext = sealRuntimeToken('fixture-key', 'runtime-1'); expect(ciphertext.includes('fixture-key')).toBe(false); expect(openRuntimeToken(ciphertext, 'runtime-1') === 'fixture-key').toBe(true); expect(() => openRuntimeToken(ciphertext, 'runtime-2')).toThrow() })
  it('denies private and reserved DNS answers', () => { for (const ip of ['127.0.0.1','10.1.2.3','172.16.0.1','192.168.0.1','169.254.169.254','::1','fc00::1','fe80::1','2001:db8::1']) expect(isPublicRuntimeIp(ip)).toBe(false); expect(isPublicRuntimeIp('8.8.8.8')).toBe(true) })
  it('uses a draft URL, port, endpoint and token without saving or returning the token', async () => {
    const send = vi.fn().mockImplementation(async (url: string) => url.startsWith('https://dns.google/') ? new Response(JSON.stringify({ Status: 0, Answer: [{ type: 1, data: '8.8.8.8' }] })) : new Response(JSON.stringify({ data: [{ id: 'openclaw/worker' }] })))
    vi.stubGlobal('fetch', send)
    const result = await probeRuntime({ ...runtime, gatewayUrl: 'https://gateway.test', port: 18789, testEndpoint: '/custom/models' }, 'fixture-token')
    expect(result.ok).toBe(true); expect(JSON.stringify(result).includes('fixture-token')).toBe(false)
    const call = send.mock.calls.find(c => c[0] === 'https://gateway.test:18789/custom/models')
    expect(Boolean(call)).toBe(true); expect(call?.[1].headers.get('Authorization') === 'Bearer fixture-token').toBe(true)
  })
  it('fails closed without a configured connection', async () => { vi.stubEnv('OPENCLAW_BASE_URL', ''); expect((await probeRuntime(runtime)).ok).toBe(false) })
  it('checks the real OpenClaw agent inventory', async () => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'openclaw/worker' }] }))); vi.stubGlobal('fetch', send)
    expect((await probeRuntime(runtime)).ok).toBe(true); expect(send.mock.calls[0][0]).toBe('https://gateway.test/v1/models')
  })
  it('dispatches to OpenClaw instead of falling back to Lovable', async () => {
    vi.stubEnv('OPENCLAW_BASE_URL', 'https://gateway.test'); vi.stubEnv('OPENCLAW_GATEWAY_TOKEN', 'test-token')
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'remote-run', choices: [{ message: { content: 'Real external result' } }] }))); vi.stubGlobal('fetch', send)
    const result = await executeExternalRuntime(runtime, { instructions: 'Review only', prompt: 'Draft', runId: 'run1', remoteAgentId: 'worker' }, async () => true)
    expect(result.text).toBe('Real external result'); expect(JSON.parse(send.mock.calls[0][1].body).model).toBe('openclaw/worker'); expect(send.mock.calls[0][1].redirect).toBe('manual')
  })
  it('verifies Hermes installation and remote agent ownership through Clawboo', async () => {
    vi.stubEnv('CLAWBOO_BASE_URL', 'https://clawboo.test'); vi.stubEnv('CLAWBOO_ACCESS_TOKEN', 'test-token')
    const send = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ runtimes: [{ id: 'hermes', connectionState: 'ready' }] }))).mockResolvedValueOnce(new Response(JSON.stringify({ agents: [{ id: 'worker', sourceId: 'hermes' }] }))); vi.stubGlobal('fetch', send)
    expect((await probeRuntime({ ...runtime, kind: 'hermes' })).ok).toBe(true); expect(send.mock.calls[0][1].headers.get('Cookie')).toBe('clawboo_access=test-token')
  })
  it('captures only the new Hermes result even when idle arrives before the committed message', async () => {
    vi.stubEnv('CLAWBOO_BASE_URL', 'https://clawboo.test'); vi.stubEnv('CLAWBOO_ACCESS_TOKEN', 'test-token')
    const encode = (value: string) => new TextEncoder().encode(value)
    const stream = new ReadableStream({ start(controller) {
      controller.enqueue(encode('event: cursor\ndata: {"cursor":7}\n\ndata: {"role":"assistant","text":"OLD"}\n\n'))
      controller.enqueue(encode('data: {"role":"user","entryId":"run1"}\n\nevent: status\ndata: {"status":"running"}\n\nevent: status\ndata: {"status":"idle"}\n\n'))
      controller.enqueue(encode('data: {"role":"assistant","text":"Hermes result"}\n\n'))
      controller.close()
    } })
    const send = vi.fn().mockResolvedValueOnce(new Response(stream)).mockResolvedValueOnce(new Response('{"ok":true}', { status: 202 })); vi.stubGlobal('fetch', send)
    const result = await executeExternalRuntime({ ...runtime, kind: 'hermes' }, { instructions: 'Review', prompt: 'Draft', runId: 'run1', remoteAgentId: 'worker' }, async () => true)
    expect(result.text).toBe('Hermes result'); expect(send.mock.calls[1][0]).toBe('https://clawboo.test/api/agents/worker/chat')
  })
})