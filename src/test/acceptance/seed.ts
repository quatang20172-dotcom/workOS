import { expect } from 'vitest'

type Actions = {
  appAuth: typeof import('@/workos/server/actions/appAuth')
  brand: typeof import('@/workos/server/actions/brand')
  brief: typeof import('@/workos/server/actions/brief')
  commerce: typeof import('@/workos/server/actions/commerce')
  payment: typeof import('@/workos/server/actions/payment')
  delivery: typeof import('@/workos/server/actions/delivery')
  review: typeof import('@/workos/server/actions/review')
  reviewRounds: typeof import('@/workos/server/actions/reviewRounds')
  pendingWork: typeof import('@/workos/server/actions/pendingWork')
  snapshot: typeof import('@/workos/server/actions/snapshot')
  staff: typeof import('@/workos/server/actions/staff')
  modules: typeof import('@/workos/server/actions/modules')
}

export async function seedAcceptance() {
  const { registry } = await import('@/workos/server/registry')
  const actions = registry as unknown as Actions
  const { authStore } = await import('@/workos/lib/app-auth')
  const { getBackendAdmin, localSignInWithPassword } = await import('@/workos/server/local-backend.server')
  const db = await getBackendAdmin()
  // Reuse the identities and credit amount from scripts/seed-accounts.ts.
  const accounts = {
    admin: { email: 'admin@aistudio.vn', password: 'Admin@123456', name: 'Longca Admin' },
    staff: { email: 'manager@aistudio.vn', password: 'Staff@123456', name: 'Studio Manager' },
    customer: { email: 'khach@mocan.vn', password: 'Khach@123456', name: 'Moc An' },
    partner: { email: 'partner@aistudio.vn', password: 'Partner@123456', name: 'Studio Partner' },
    other: { email: 'acceptance-b@example.test', password: 'Acceptance@123456', name: 'Customer B' },
    restricted: { email: 'acceptance-staff@example.test', password: 'Acceptance@123456', name: 'Restricted Staff' },
  }
  const ids = {} as Record<keyof typeof accounts, string>
  for (const key of Object.keys(accounts) as (keyof typeof accounts)[]) {
    const result = await actions.appAuth.localSignUp({ ...accounts[key], consent: true, consentVersion: '2026-12-05' })
    expect(result).toMatchObject({ localMode: true, ok: true })
    const auth = localSignInWithPassword(accounts[key])
    if (!auth.ok) throw new Error(auth.error)
    ids[key] = auth.user.id
  }
  const { notificationEventsSettled } = await import('@/workos/server/notification-action-hooks.server')
  // Outbox reconciliation runs after an action answers; wait for it so disk snapshots are stable.
  const as = <T>(key: keyof typeof accounts, work: () => Promise<T>) =>
    authStore.run({ authUserId: ids[key], email: accounts[key].email, metadata: {} }, work)
      .finally(() => notificationEventsSettled())
  // Fixture setup only: all workflow transitions below go through registry actions.
  for (const [key, role, permissions] of [
    ['staff', 'manager', null],
    ['restricted', 'specialist', ['work.read', 'work.manage']],
  ] as const) {
    const found = await db.from('app_docs').select('*').eq('collection', 'users').eq('id', ids[key]).maybeSingle()
    await db.from('app_docs').upsert({ ...found.data, data: { ...found.data.data, role, permissions } })
  }
  await db.from('app_docs').upsert({
    collection: 'credit-transactions', id: `seed-credit-${ids.customer}`,
    data: { customer: ids.customer, amount: 5000000, text: 'Acceptance seed credit' },
  })
  await db.from('app_docs').upsert({
    collection: 'partner-memberships', id: ids.partner,
    data: { userId: ids.partner, active: true },
  })
  await db.from('app_docs').upsert({
    collection: 'partner-profiles', id: ids.partner,
    data: { userId: ids.partner, name: 'Studio Partner', email: accounts.partner.email, skills: ['logo'], share: 0.7, status: 'active' },
  })
  expect(await actions.appAuth.localSignIn({ ...accounts.customer })).toMatchObject({ ok: true, role: 'customer' })
  expect(await actions.appAuth.localSignIn({ ...accounts.staff, staff: true })).toMatchObject({ ok: true, role: 'manager' })
  return { actions, as, ids, db }
}
