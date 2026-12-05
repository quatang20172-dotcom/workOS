import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { request } from 'node:https'
import { isPublicRuntimeIp } from '../ai/runtime-network.server'

const MAX_BYTES = 256000
const blockedV6 = new BlockList()
for (const [network, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) blockedV6.addSubnet(network, prefix, 'ipv6')
export async function knowledgeUrlTarget(value: string) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443') throw new Error('Chỉ nhận URL HTTPS công khai trên cổng 443.')
  const hostname = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(hostname) ? [{ address: hostname, family: isIP(hostname) }] : await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(a => !isPublicRuntimeIp(a.address) || a.family === 6 && blockedV6.check(a.address, 'ipv6'))) throw new Error('Không nhận địa chỉ nội bộ hoặc IP không công khai.')
  return { url, address: addresses[0] }
}
export function stripKnowledgeHtml(html: string) {
  return html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|amp|lt|gt|quot|apos);/g, entity => ({ '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" })[entity] ?? entity)
    .replace(/\s+/g, ' ').trim()
}
export async function readKnowledgeUrl(value: string): Promise<string> {
  const { url, address } = await knowledgeUrlTarget(value)
  // Pin the screened DNS address to this connection; no redirect or second DNS resolution.
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'GET', agent: false,
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
      headers: { Accept: 'text/html, text/plain, text/markdown', 'Accept-Encoding': 'identity' },
    }, res => {
      const type = String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
      if (res.statusCode !== 200 || !['text/html', 'text/plain', 'text/markdown'].includes(type) || res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') {
        res.resume(); req.destroy(new Error('URL phải trả văn bản trực tiếp (không chuyển hướng).')); return
      }
      if (Number(res.headers['content-length']) > MAX_BYTES) { req.destroy(new Error('Tài liệu URL tối đa 256 KB.')); return }
      const parts: Buffer[] = []; let size = 0
      res.on('data', (part: Buffer) => {
        size += part.length
        if (size > MAX_BYTES) req.destroy(new Error('Tài liệu URL tối đa 256 KB.'))
        else parts.push(part)
      })
      res.on('error', reject)
      res.on('end', () => { const text = Buffer.concat(parts).toString('utf8'); resolve(type === 'text/html' ? stripKnowledgeHtml(text) : text.trim()) })
    })
    const timer = setTimeout(() => req.destroy(new Error('URL quá thời gian 10 giây.')), 10000)
    req.on('close', () => clearTimeout(timer))
    req.on('error', reject)
    req.end()
  })
}
