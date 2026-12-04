import { expect, it } from 'vitest'
import { brandKitInput, formatBrandDigest, partnerBrandView } from './brand-kit'

const kit = () => brandKitInput.parse({ customer: 'a', name: 'Mộc An', status: 'active', colors: [{ name: 'Green', hex: '#12aBcF', role: 'primary' }], fonts: [{ family: 'Inter', usage: 'body', fallback: 'sans-serif' }], voice: { tone: 'Ấm áp', avoidWords: [{ text: 'rẻ nhất' }] }, rules: [{ kind: 'dont', text: 'Không kéo giãn logo' }] })
it('accepts six digit hex and rejects malformed values', () => {
  for (const hex of ['#123', '123456', '#12345G', '#12345678']) expect(brandKitInput.safeParse({ ...kit(), colors: [{ name: '', hex, role: 'primary' }] }).success).toBe(false)
  expect(brandKitInput.safeParse(kit()).success).toBe(true)
})
it('enforces voice, rule and array limits', () => {
  expect(brandKitInput.safeParse({ ...kit(), voice: { tone: 'x'.repeat(601) } }).success).toBe(false)
  expect(brandKitInput.safeParse({ ...kit(), voice: { audience: 'x'.repeat(401) } }).success).toBe(false)
  expect(brandKitInput.safeParse({ ...kit(), rules: [{ kind: 'do', text: 'x'.repeat(301) }] }).success).toBe(false)
  expect(brandKitInput.safeParse({ ...kit(), logos: Array.from({ length: 13 }, () => ({ media: 'm', variant: 'primary' })) }).success).toBe(false)
})
it('rejects references without media or a safe HTTPS URL and unknown fields', () => {
  expect(brandKitInput.safeParse({ ...kit(), references: [{ note: '' }] }).success).toBe(false)
  expect(brandKitInput.safeParse({ ...kit(), references: [{ url: 'javascript:alert(1)' }] }).success).toBe(false)
  expect(brandKitInput.safeParse({ ...kit(), updatedBy: 'spoof' }).success).toBe(false)
})
it('produces deterministic bounded guidance and never truncates signed links', () => {
  const data = kit()
  expect(formatBrandDigest(data)).toBe(formatBrandDigest(structuredClone(data)))
  expect(formatBrandDigest(data)).toContain('#12aBcF')
  expect(formatBrandDigest(data)).toContain('Inter')
  expect(formatBrandDigest(data)).toContain('rẻ nhất')
  const url = 'https://storage.example/logo?token=' + 'a'.repeat(200)
  const long = { ...data, rules: Array.from({ length: 30 }, () => ({ kind: 'do' as const, text: 'x'.repeat(300) })) }
  expect(formatBrandDigest(long, [url]).length).toBeLessThanOrEqual(1500)
  expect(formatBrandDigest(long, [url]).endsWith(url)).toBe(true)
})
it('projects partner guidance without identifiers, customer contacts or free-form references', () => {
  const data = { ...kit(), customer: 'private-id', name: 'Owner private@example.com', voice: { ...kit().voice, tone: 'Call 0901234567 or private@example.com' }, references: [{ url: 'https://example.com/private', note: 'private@example.com' }] }
  const view = JSON.stringify(partnerBrandView(data))
  expect(view).not.toContain('private-id')
  expect(view).not.toContain('0901234567')
  expect(view).not.toContain('private@example.com')
  expect(view).not.toContain('references')
  expect(view).toContain('#12aBcF')
})
