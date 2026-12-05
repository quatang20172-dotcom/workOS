import { expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ findGlobal: vi.fn() }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getPublicLegal } from './legal'
import { legalDefaults } from '@/workos/lib/legal'
it('publishes only legal fields with defaults without authentication', async () => {
  m.findGlobal.mockResolvedValue({ supportContact: 'private', notificationOutbox: ['private'], secret: 'private' })
  expect(await getPublicLegal()).toEqual(legalDefaults)
  expect(m.findGlobal).toHaveBeenCalledWith({ slug: 'studio-settings', overrideAccess: true, depth: 0 })
})
it('returns edited policy text as data', async () => {
  m.findGlobal.mockResolvedValue({ ...legalDefaults, legalVersion: 'v2', legalTerms: '<script>plain text only</script>' })
  expect(await getPublicLegal()).toMatchObject({ legalVersion: 'v2', legalTerms: '<script>plain text only</script>' })
})
