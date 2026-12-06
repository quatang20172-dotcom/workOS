import { expect, it } from 'vitest'
import { startsMessageDay } from './MessageDay'
it('groups messages at midnight in Vietnam instead of the server timezone', () => {
  const before = Date.parse('2026-12-05T16:59:59Z'), after = Date.parse('2026-12-05T17:00:00Z')
  expect(startsMessageDay(before)).toBe(true)
  expect(startsMessageDay(before + 1, before)).toBe(false)
  expect(startsMessageDay(after, before)).toBe(true)
})

it('labels today, yesterday and older dates in Vietnam time', async () => {
  const { messageDayLabel } = await import('./MessageDay')
  const now = Date.parse('2026-12-06T17:30:00Z')
  expect(messageDayLabel(now, now)).toBe('Hôm nay')
  expect(messageDayLabel(Date.parse('2026-12-06T16:59:59Z'), now)).toBe('Hôm qua')
  expect(messageDayLabel(Date.parse('2026-12-01T00:00:00Z'), now)).toBe('01/12/2026')
})
