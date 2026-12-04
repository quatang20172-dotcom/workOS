import { describe, expect, it } from 'vitest'
import { toActor, withTypedActors } from './actor'

describe('toActor', () => {
  it('keeps fixed actors', () => {
    expect(toActor('system')).toBe('system')
    expect(toActor('owner')).toBe('owner')
    expect(toActor('client')).toBe('client')
  })
  it('keeps known personas', () => {
    expect(toActor('mai')).toBe('mai')
    expect(toActor('khoa')).toBe('khoa')
  })
  it('falls back to system for unknown or non-string values', () => {
    expect(toActor('someone-else')).toBe('system')
    expect(toActor('')).toBe('system')
    expect(toActor(undefined)).toBe('system')
    expect(toActor(42)).toBe('system')
    expect(toActor('toString')).toBe('system')
  })
})

describe('withTypedActors', () => {
  it('maps every event actor and keeps other fields', () => {
    const events = [{ id: 'a', t: 1, actor: 'lan', text: 'x' }, { id: 'b', t: 2, actor: 'ghost', text: 'y', internal: true }]
    expect(withTypedActors(events)).toEqual([{ id: 'a', t: 1, actor: 'lan', text: 'x' }, { id: 'b', t: 2, actor: 'system', text: 'y', internal: true }])
  })
  it('handles missing events', () => {
    expect(withTypedActors(undefined)).toEqual([])
  })
})
