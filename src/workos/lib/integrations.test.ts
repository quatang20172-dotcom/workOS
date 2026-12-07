import { describe, expect, it } from 'vitest'
import { CATALOG, GROUPS, buildCards, cardStatus, filterCards, maskSecret, redactSecrets, type HubConnection } from './integrations'

describe('maskSecret', () => {
  it('shows at most the last 4 characters', () => {
    expect(maskSecret('sk_live_abcdefghijklmnop1234')).toBe('••••1234')
    expect(maskSecret('  sk_live_abcdefghijklmnop1234  ')).toBe('••••1234')
  })
  it('hides short secrets completely and returns empty for nothing', () => {
    expect(maskSecret('short123')).toBe('••••')
    expect(maskSecret('')).toBe('')
    expect(maskSecret(undefined)).toBe('')
  })
  it('never contains the original prefix', () => {
    const secret = 'ar_live_9f8e7d6c5b4a39281706'
    expect(maskSecret(secret)).not.toContain('ar_live')
    expect(maskSecret(secret).replace(/•/g, '').length).toBeLessThanOrEqual(4)
  })
})

describe('redactSecrets', () => {
  it('removes bearer tokens, key-shaped strings, query tokens and key=value pairs', () => {
    const text = 'Lỗi 401 Authorization: Bearer abc.def.ghi123 url https://x.test/a?token=SECRETVALUE&x=1 key sk-proj-AAAABBBBCCCCDDDD api_key=zzz999'
    const out = redactSecrets(text)
    expect(out).not.toContain('abc.def.ghi123')
    expect(out).not.toContain('SECRETVALUE')
    expect(out).not.toContain('sk-proj-AAAABBBBCCCCDDDD')
    expect(out).not.toContain('zzz999')
    expect(out).toContain('Lỗi 401')
  })
  it('removes known values and long hex/base64 blobs', () => {
    expect(redactSecrets('khóa hunter2xyz sai', ['hunter2xyz'])).toBe('khóa [đã ẩn] sai')
    expect(redactSecrets(`sig ${'a1'.repeat(20)}`)).not.toMatch(/a1a1a1/)
  })
  it('keeps ordinary Vietnamese messages and UUIDs readable and bounded', () => {
    expect(redactSecrets('Máy chủ MCP không phản hồi.')).toBe('Máy chủ MCP không phản hồi.')
    expect(redactSecrets('run 123e4567-e89b-12d3-a456-426614174000')).toContain('123e4567-e89b-12d3-a456-426614174000')
    expect(redactSecrets('x'.repeat(900)).length).toBeLessThanOrEqual(500)
  })
})

describe('catalog', () => {
  it('covers every group with unique ids and setup notes', () => {
    expect(new Set(CATALOG.map(c => c.id)).size).toBe(CATALOG.length)
    for (const g of GROUPS) expect(CATALOG.some(c => c.group === g.id)).toBe(true)
    for (const c of CATALOG) expect(c.setup.length).toBeGreaterThan(0)
    for (const id of ['gdrive', 'onedrive', 'dropbox', 'telegram', 'slack', 'misa', 'viettel', 'ics', 'api-keys', 'webhooks']) expect(CATALOG.find(c => c.id === id)?.soon).toBe(true)
  })
  it('derives card status from instances', () => {
    const entry = CATALOG.find(c => c.id === 'mcp')!
    expect(cardStatus(entry, [])).toBe('not_connected')
    expect(cardStatus(entry, [{ status: 'active' }, { status: 'error' }])).toBe('error')
    expect(cardStatus(entry, [{ status: 'paused' }, { status: 'active' }])).toBe('active')
    expect(cardStatus(CATALOG.find(c => c.id === 'gdrive')!, [{ status: 'active' }])).toBe('soon')
  })
  it('builds cards and filters by accent-insensitive text and status', () => {
    const conn = { id: 'mcp:1', catalogId: 'mcp', status: 'active', detail: '3 công cụ' } as HubConnection
    const cards = buildCards([conn], { documents: { status: 'active', detail: 'Có sẵn' } })
    expect(cards.find(c => c.id === 'mcp')).toMatchObject({ status: 'active', instances: 1, detail: '3 công cụ' })
    expect(cards.find(c => c.id === 'documents')?.status).toBe('active')
    expect(filterCards(cards, 'hoa don').map(c => c.group)).toContain('invoice')
    expect(filterCards(cards, '', 'soon').every(c => c.soon)).toBe(true)
  })
})
