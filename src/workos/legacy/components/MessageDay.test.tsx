import { expect, it } from 'vitest'
import { startsMessageDay } from './MessageDay'
it('groups messages at midnight in Vietnam instead of the server timezone', () => {
  const before = Date.parse('2026-12-05T16:59:59Z'), after = Date.parse('2026-12-05T17:00:00Z')
  expect(startsMessageDay(before)).toBe(true)
  expect(startsMessageDay(before + 1, before)).toBe(false)
  expect(startsMessageDay(after, before)).toBe(true)
})
