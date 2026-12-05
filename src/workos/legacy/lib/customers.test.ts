import { expect, it } from 'vitest'
import type { Customer } from '../store'
import { customersCsv, matchesCustomer } from './customers'

const customers = [
  { id: 'one', name: 'Mộc An', contact: 'Lan', email: 'lan@example.com', phone: '090 123 4567', tags: ['VIP'], plan: { code: 'monthly', renewAt: 0 }, industry: '' },
  { id: 'two', name: 'Mộc Hai', contact: 'Long', email: 'long@example.com', phone: '0912345678', tags: ['Mới'], industry: 'Cafe' },
] as Customer[]

it('combines name/email/phone search with exact tag and plan filters', () => {
  const select = (search: string, tag = '', plan = '') => customers.filter(c => matchesCustomer(c, { search, tag, plan })).map(c => c.id)
  expect(select('MỘC', 'VIP')).toEqual(['one'])
  expect(select('LAN@EXAMPLE.COM', 'VIP', 'monthly')).toEqual(['one'])
  expect(select('lan', 'Mới')).toEqual([])
  expect(select('0901234567', 'VIP')).toEqual(['one'])
  expect(select('090-123-4567', 'VIP')).toEqual(['one'])
  expect(select('mộc', '', 'none')).toEqual(['two'])
  expect(select('mộc', 'VIP', 'none')).toEqual([])
  expect(select('mộc', 'VI')).toEqual([])
})

it('exports only supplied rows, quotes CSV text and neutralizes spreadsheet formulas', () => {
  const csv = customersCsv([{ ...customers[0], name: '=1+1', contact: 'Lan, "Studio"' }], () => 'Gói tháng')
  expect(csv.startsWith('\ufeff')).toBe(true)
  expect(csv.split('\r\n')).toHaveLength(2)
  expect(csv).toContain('"\'=1+1"')
  expect(csv).toContain('"Lan, ""Studio"""')
  expect(csv).toContain('"090 123 4567"')
  expect(csv).toContain('Gói tháng')
  expect(csv).not.toContain('long@example.com')
  expect(customersCsv([], () => '').split('\r\n')).toHaveLength(1)
})
