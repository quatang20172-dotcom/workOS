import { describe, expect, it } from 'vitest'
import { briefFormSchema } from './brief-form'
import { serviceBriefForm } from './brief-templates'
import { SME_PACKAGES, packageBriefForm, recommendPackage, snapshotPackage } from './sme-packages'

describe('curated SME packages', () => {
  it('defines three complete packages and deduplicates shared brief fields', () => {
    expect(SME_PACKAGES).toHaveLength(3)
    for (const pack of SME_PACKAGES) {
      const form = packageBriefForm(pack.code)!
      expect(briefFormSchema.safeParse(form).success).toBe(true)
      expect(new Set(form.fields.map(f => f.key)).size).toBe(form.fields.length)
      expect(form.fields.filter(f => f.key === 'goal')).toHaveLength(1)
      expect(serviceBriefForm(pack.code)).toEqual(form)
      expect(pack.basePrice).toBeGreaterThan(0)
      expect(pack.skills).toContain('qc')
    }
  })
  it('copies negotiated service terms independently from the live catalog', () => {
    const service = { ...SME_PACKAGES[0], basePrice: 2000000, includedRevisions: 4, deliverables: [{ label: 'Agreed output' }] }
    const snapshot = snapshotPackage(service)!
    service.deliverables[0].label = 'Changed output'
    service.basePrice = 3000000
    expect(snapshot).toMatchObject({ price: 2000000, includedRevisions: 4, depositPct: 50, deliverables: ['Agreed output'] })
    expect(snapshotPackage({ ...service, code: 'logo' })).toBeNull()
  })
  it('uses the seven-day goal before the industry fallback', () => {
    expect(recommendPackage('Cà phê', 'Cần landing page')).toBe('sme-landing')
    expect(recommendPackage('Giáo dục', 'Bán sản phẩm')).toBe('sme-sales')
    expect(recommendPackage('Cà phê', '')).toBe('sme-weekly')
  })
})
