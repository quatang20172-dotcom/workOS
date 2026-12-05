import { expect, it, vi } from 'vitest'
import { Users } from './Users'
import type { Req } from '../payload-lite'
const hook = Users.hooks!.beforeChange![0]
it('copies current defaults to new customers only', async () => {
  const findGlobal = vi.fn().mockResolvedValue({ notificationDefaults: { draft: false, payment: true, marketing: true } })
  const req = { user: null, context: {}, payload: { findGlobal } } as unknown as Req
  const result = await hook({ operation: 'create', data: { name: 'Customer', role: 'customer' }, req })
  expect(result.notificationPreferences).toEqual({ draft: false, payment: true, marketing: true })
  expect(findGlobal).toHaveBeenCalledWith({ slug: 'studio-settings', depth: 0, overrideAccess: true })
  findGlobal.mockClear()
  const originalDoc = { id: 'c', role: 'customer', notificationPreferences: { draft: true, payment: false, marketing: false } }
  const updated = await hook({ operation: 'update', data: { notificationPreferences: originalDoc.notificationPreferences }, originalDoc, req })
  expect(updated.notificationPreferences).toEqual(originalDoc.notificationPreferences)
  expect(findGlobal).not.toHaveBeenCalled()
})
it('falls back for existing globals and skips staff creation', async () => {
  const findGlobal = vi.fn().mockResolvedValue({})
  const req = { user: null, context: {}, payload: { findGlobal } } as unknown as Req
  expect((await hook({ operation: 'create', data: { name: 'Customer' }, req })).notificationPreferences).toEqual({ draft: true, payment: true, marketing: false })
  findGlobal.mockClear()
  await hook({ operation: 'create', data: { name: 'Staff', role: 'specialist' }, req })
  expect(findGlobal).not.toHaveBeenCalled()
})
