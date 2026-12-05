import { getPayloadClient } from '@/workos/lib/payload'
import { legalSchema } from '@/workos/lib/legal'

// Public allowlist: never expose the whole StudioSettings document.
export async function getPublicLegal() {
  const payload = await getPayloadClient()
  const source = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 })
  return legalSchema.parse({ legalVersion: source.legalVersion, legalTerms: source.legalTerms, legalPrivacy: source.legalPrivacy, legalRefund: source.legalRefund })
}
