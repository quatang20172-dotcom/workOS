import { expect, it } from 'vitest'
import type { Order } from '../store'
import { ordersCsv } from './orders-csv'

it('escapes customer text and exports only supplied filtered rows with numeric amounts', () => {
  const orders = [
    { code: 'AIS-1', customer: 'one', service: 'logo', price: { total: 1200000 }, paid: 600000, createdAt: 0 },
    { code: 'AIS-2', customer: 'two', service: 'video', price: { total: 2000000 }, paid: 0, createdAt: 0 },
  ] as Order[]
  const csv = ordersCsv(orders.filter(o => o.service === 'logo'), () => 'Long, "Studio"', () => 'Logo', () => 'Đang làm')
  expect(csv.split('\r\n')).toHaveLength(2)
  expect(csv).toContain('"Long, ""Studio"""')
  expect(csv).toContain(',1200000,600000,')
  expect(csv).not.toContain('AIS-2')
  expect(ordersCsv([], () => '', () => '', () => '').split('\r\n')).toHaveLength(1)
})

it.each(['=1+1', '+SUM(A1)', '-1+1', '@SUM(A1)', ' \t=1', '\r@formula', '\n+1'])('neutralizes formula prefix %j in every text column', value => {
  const order = { code: value, customer: 'c', price: { total: 10 }, paid: 0, createdAt: 0 } as unknown as Order
  const csv = ordersCsv([order], () => value, () => value, () => value)
  expect(csv).toContain(`"'${value}"`)
  expect(csv.split(`"'${value}"`)).toHaveLength(5)
  expect(csv).toContain(',10,0,')
})
