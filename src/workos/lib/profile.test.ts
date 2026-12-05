import { expect, it } from 'vitest'
import { profileCompletion, profileInput, taxNumber, vietnamPhone, type ProfileInput } from './profile'

export const profileFixture = (): ProfileInput => ({
  name: 'Nguyễn An', phone: '', zalo: '', title: '', businessName: '', taxId: '', industry: '', billingAddress: '', contacts: [],
  notifications: { draft: true, payment: true, marketing: false, inputRequired: true, delivery: true }, language: 'vi', timezone: 'Asia/Saigon', experience: '', portfolio: '', skills: [],
})
it.each(['0901234567', '+84901234567', '0321234567', ''])('accepts Vietnamese mobile %s', phone => expect(vietnamPhone.safeParse(phone).success).toBe(true))
it.each(['0123456789', '123', '+12025550123', '09012345678'])('rejects invalid Vietnamese mobile %s', phone => expect(vietnamPhone.safeParse(phone).success).toBe(false))
it.each(['0123456789', '0123456789001', '0123456789-001', ''])('accepts tax number %s', tax => expect(taxNumber.safeParse(tax).success).toBe(true))
it.each(['123', '0123456789-01', '012345678901', '012345678x'])('rejects tax number %s', tax => expect(taxNumber.safeParse(tax).success).toBe(false))
it('validates contact emails, links, timezone and rejects identity or role injection', () => {
  const data = profileFixture()
  expect(profileInput.safeParse(data).success).toBe(true)
  for (const patch of [{ name: 'A' }, { contacts: [{ name: 'An', role: '', phone: '', email: 'bad', notify: true }] }, { portfolio: 'javascript:alert(1)' }, { timezone: 'invalid' }, { id: 'other' }, { role: 'admin' }]) {
    expect(profileInput.safeParse({ ...data, ...patch }).success).toBe(false)
  }
})
it('calculates deterministic role-specific completeness and hints', () => {
  const data = profileFixture()
  expect(profileCompletion(data, 'customer')).toEqual({ percent: 10, missing: ['Ảnh đại diện', 'Số điện thoại', 'Zalo', 'Chức danh', 'Tên doanh nghiệp', 'Mã số thuế', 'Địa chỉ hóa đơn', 'Ngành', 'Người liên hệ'] })
  const full = { ...data, phone: '0901234567', zalo: '0901234567', title: 'Designer', businessName: 'An Studio', taxId: '0123456789', billingAddress: 'HCM', industry: 'Design', contacts: [{ name: 'An', role: '', phone: '', email: 'an@example.com', notify: true }], skills: ['logo'], experience: 'senior' as const, portfolio: 'https://example.com' }
  expect(profileCompletion(full, 'customer', true)).toEqual({ percent: 100, missing: [] })
  expect(profileCompletion(full, 'specialist', true)).toEqual({ percent: 100, missing: [] })
  expect(profileCompletion(data, 'specialist').percent).toBe(13)
})
