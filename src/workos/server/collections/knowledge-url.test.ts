import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ lookup: vi.fn() }))
vi.mock('node:dns/promises', () => ({ lookup: m.lookup, default: { lookup: m.lookup } }))
import { knowledgeUrlTarget, stripKnowledgeHtml } from './knowledge-url.server'
beforeEach(() => { m.lookup.mockReset() })
it.each(['https://127.0.0.1', 'https://10.0.0.1', 'https://169.254.169.254', 'https://[::1]', 'https://[::ffff:127.0.0.1]', 'https://[2002:7f00:1::]', 'http://example.com', 'https://u:p@example.com', 'https://example.com:8443'])('rejects unsafe target %s', async url => {
  await expect(knowledgeUrlTarget(url)).rejects.toThrow()
})
it('rejects mixed DNS answers and returns a screened address for connection pinning', async () => {
  m.lookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }, { address: '192.168.1.1', family: 4 }])
  await expect(knowledgeUrlTarget('https://example.com')).rejects.toThrow('nội bộ')
  m.lookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }])
  expect((await knowledgeUrlTarget('https://example.com')).address.address).toBe('8.8.8.8')
})
it('strips executable markup and never returns HTML for rendering', () => {
  expect(stripKnowledgeHtml('<script>secret()</script><style>bad</style><p>Cà phê &amp; trà</p>')).toBe('Cà phê & trà')
})
