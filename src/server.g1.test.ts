import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ fetch: vi.fn(), mcp: vi.fn() }))
vi.mock('./lib/error-capture', () => ({ consumeLastCapturedError: () => undefined }))
vi.mock('@tanstack/react-start/server-entry', () => ({ default: { fetch: m.fetch } }))
vi.mock('./workos/server/mcp.server', () => ({ handleMcpRequest: m.mcp }))
import server from './server'
import { renderErrorPage } from './lib/error-page'
afterEach(() => vi.restoreAllMocks())
it('returns Vietnamese 429 and security headers before invoking MCP again', async () => {
  m.mcp.mockImplementation(async () => new Response('ok'))
  const req = new Request('https://studio.test/api/mcp', { method: 'POST' })
  for (let i = 0; i < 20; i++) expect((await server.fetch(req, {}, {})).status).toBe(200)
  const response = await server.fetch(req, {}, {})
  expect(response.status).toBe(429)
  expect(await response.text()).toContain('Bạn thao tác quá nhanh')
  expect(response.headers.get('Retry-After')).toBeTruthy()
  expect(response.headers.get('X-Frame-Options')).toBe('DENY')
  expect(m.mcp).toHaveBeenCalledTimes(20)
})
it('logs a request id without raw exceptions and returns a Vietnamese error page', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  m.fetch.mockRejectedValueOnce(new Error('secret-password buyer@example.test'))
  const response = await server.fetch(new Request('https://studio.test/'), {}, {})
  expect(response.status).toBe(500)
  expect(await response.text()).toContain('Không tải được trang')
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret-password|buyer@example/)
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ requestId: response.headers.get('X-Request-Id') }))
  expect(renderErrorPage()).toContain('lang="vi"')
})
