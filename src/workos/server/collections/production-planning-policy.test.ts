import { describe, expect, it } from 'vitest'
import { calculateLoads, defaultProductionSettings, orderSla, productionSettingsSchema, suggestAssignments, unassignedDepositSince, workingHoursBetween, workPoints } from './production-planning-policy'

const settings = defaultProductionSettings()
const time = (s: string) => Date.parse(s)
const now = time('2026-12-07T08:00:00+07:00')
const service = { id: 'svc', code: 'logo', slaDays: 1 }
const order = { id: 'o', status: 'active', jobState: 'queued', reviewer: 's1', service: 'svc', dueAt: '2026-12-08T17:00:00+07:00' }

describe('production load', () => {
  it('counts open jobs once, sums S/M/L points and ignores canceled/unpaid/finished work', () => {
    const services = [service, { id: 'post', code: 'post' }, { id: 'video', code: 'video' }]
    const loads = calculateLoads([
      { id: 's1', name: 'An', role: 'specialist', skills: ['logo'] },
      { id: 'off', role: 'specialist', active: false }, { id: 'manager', role: 'manager' },
    ], [
      order, { ...order, service: 'post' }, { ...order, service: 'video' },
      ...['awaiting_deposit', 'awaiting_final', 'canceled', 'completed'].map(status => ({ ...order, status })),
      { ...order, jobState: 'accepted' }, { ...order, reviewer: 'someone-else' },
    ], services, settings, now)
    expect(loads).toHaveLength(1)
    expect(loads[0]).toMatchObject({ count: 3, points: 6, capacity: 5 })
    expect(workPoints({ code: 'custom' }, settings)).toBe(2)
    expect(workPoints(service, { ...settings, serviceSizes: { logo: 'L' } })).toBe(3)
    expect(calculateLoads([{ id: 's1', role: 'specialist' }], [], [], { ...settings, capacities: { s1: 9 } }, now)[0].capacity).toBe(9)
  })
})
describe('stage SLA in Vietnam work hours', () => {
  it('changes risk with stage using the same deadline', () => {
    const dueAt = '2026-12-07T12:00:00+07:00'
    expect(orderSla({ ...order, dueAt }, service, settings, now).risk).toBe('late')
    expect(orderSla({ ...order, dueAt, jobState: 'submitted' }, service, settings, now)).toMatchObject({ risk: 'tight', availableHours: 4 })
    expect(orderSla({ ...order, dueAt, jobState: 'client_review' }, service, settings, now).risk).toBe('ok')
    expect(orderSla({ ...order, dueAt: '2026-12-07T07:59:00+07:00' }, service, settings, now).risk).toBe('late')
  })
  it('treats exactly enough time as tight and missing data as unknown', () => {
    expect(orderSla({ ...order, dueAt: '2026-12-07T17:00:00+07:00' }, service, settings, now).risk).toBe('tight')
    expect(orderSla({ ...order, dueAt: 'invalid' }, service, settings, now).risk).toBe('unknown')
    expect(orderSla(order, {}, settings, now).risk).toBe('unknown')
    expect(orderSla({ ...order, status: 'completed' }, service, settings, now).risk).toBe('closed')
    expect(orderSla({ ...order, packageSnapshot: { slaDays: 2 } }, service, settings, now).risk).toBe('tight')
  })
  it('excludes nights and weekends and respects custom weekdays and hours', () => {
    const friday = time('2026-12-04T16:00:00+07:00')
    const monday = time('2026-12-07T09:00:00+07:00')
    expect(workingHoursBetween(friday, monday, settings)).toBe(2)
    expect(workingHoursBetween(monday, friday, settings)).toBe(0)
    expect(workingHoursBetween(now, now + 14 * 86400000, settings)).toBe(90)
    expect(workingHoursBetween(time('2026-12-06T08:00:00+07:00'), time('2026-12-06T12:00:00+07:00'), { ...settings, workDays: [0], startHour: 9, endHour: 11 })).toBe(2)
  })
})
it('ranks skill first then lowest points and stable id, explaining capacity', () => {
  const loads = calculateLoads([
    { id: 'busy', role: 'specialist', skills: ['logo'] },
    { id: 'b', role: 'specialist', skills: ['logo'] },
    { id: 'a', role: 'specialist', skills: ['logo'] },
    { id: 'unskilled', role: 'specialist', skills: [] },
  ], [{ ...order, reviewer: 'busy' }], [service], settings, now)
  const result = suggestAssignments(loads, 'logo', 6)
  expect(result.map(s => s.id)).toEqual(['a', 'b', 'busy', 'unskilled'])
  expect(result[0].reason).toContain('Đúng kỹ năng dịch vụ')
  expect(result[0].reason).toContain('Vượt sức chứa')
  expect(result[3].reason).toContain('Chưa có kỹ năng')
})
describe('unassigned paid deposit attention', () => {
  const unassigned = { ...order, reviewer: null }
  const payment = { order: 'o', kind: 'deposit', status: 'paid', paidAt: new Date(now - 4 * 3600000).toISOString() }
  it('uses strictly more than four elapsed hours, independent of the work calendar', () => {
    expect(unassignedDepositSince(unassigned, [payment], now)).toBeNull()
    expect(unassignedDepositSince(unassigned, [payment], now + 1)).toBe(payment.paidAt)
    expect(unassignedDepositSince(order, [payment], now + 1)).toBeNull()
  })
  it('uses the last paid deposit leg and ignores other payments or unknown timestamps', () => {
    expect(unassignedDepositSince(unassigned, [payment, { ...payment, paidAt: new Date(now).toISOString() }], now + 1)).toBeNull()
    for (const changed of [{ status: 'pending' }, { kind: 'final' }, { order: 'other' }, { paidAt: 'invalid' }]) {
      expect(unassignedDepositSince(unassigned, [{ ...payment, ...changed }], now + 1)).toBeNull()
    }
    for (const status of ['canceled', 'completed', 'awaiting_deposit', 'awaiting_final']) {
      expect(unassignedDepositSince({ ...unassigned, status }, [payment], now + 1)).toBeNull()
    }
  })
})
it('validates settings on the server', () => {
  expect(productionSettingsSchema.safeParse(settings).success).toBe(true)
  for (const value of [{ defaultCapacity: 0 }, { capacities: { x: NaN } }, { endHour: 8 }, { workDays: [] }, { workDays: [1, 1] }, { serviceSizes: { x: 'XL' } }]) {
    expect(productionSettingsSchema.safeParse({ ...settings, ...value }).success).toBe(false)
  }
})
