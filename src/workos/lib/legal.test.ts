import { expect, it } from 'vitest'
import { consentRecord, legalDefaults, legalSchema } from './legal'
import { settingsChange } from '../server/collections/admin-settings-policy'
import { exportProfile } from '../server/collections/data-export-policy'

it('provides Vietnamese templates with explicit placeholders for all policies', () => {
  expect(legalSchema.parse({})).toEqual(legalDefaults)
  for (const text of [legalDefaults.legalTerms, legalDefaults.legalPrivacy, legalDefaults.legalRefund]) {
    expect(text).toContain('Bản mẫu – cần luật sư xem')
    expect(text).toContain('[')
  }
})
it('requires explicit consent and current version and stamps the server clock', () => {
  expect(() => consentRecord('v2', false, 'v2')).toThrow('đồng ý')
  expect(() => consentRecord('v2', true, 'v1')).toThrow('đồng ý')
  const value = consentRecord('v2', true, 'v2', new Date('2026-12-05T00:00:00Z'))
  expect(value).toEqual({ version: 'v2', acceptedAt: '2026-12-05T00:00:00.000Z', terms: true, dataProcessing: true })
  expect(exportProfile({ legalConsent: { ...value, secret: 'hidden' }, password: 'hidden' })).toHaveProperty('legalConsent', value)
  expect(JSON.stringify(exportProfile({ password: 'hidden' }))).not.toContain('hidden')
})
it('requires a version change for revised legal content and keeps the settings audit', () => {
  const next = { ...legalDefaults, legalTerms: 'Updated terms with sufficient length.' }
  expect(() => settingsChange('phap-ly', legalDefaults, next, legalDefaults, 'admin')).toThrow('phiên bản')
  expect(settingsChange('phap-ly', legalDefaults, { ...next, legalVersion: 'v2' }, legalDefaults, 'admin')).toMatchObject({ section: 'phap-ly', actor: 'admin', after: { legalVersion: 'v2' } })
})
