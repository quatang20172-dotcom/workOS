import { describe, it, expect } from 'vitest'
import { canManageModules, partnerCanSeeOffer, publicOffer, salesReady, knowledgeVersion, type SalesWorkspace, type PartnerProfile, type PartnerOffer } from '@/workos/lib/modules'
import { ALL_PERMISSIONS, hasStaffPermission } from '@/workos/lib/staffPermissions'

describe('Module role boundaries', () => {
  it('gives admin all four module permissions', () => {
    const user = { id: 'admin', collection: 'users', role: 'admin' }
    for (const permission of ['agents.read', 'agents.manage', 'sales.manage', 'partners.manage', 'partners.payout'] as const) expect(canManageModules(user, permission)).toBe(true)
  })
  it('does not let finance configure runtime', () => expect(canManageModules({ id: 'finance', collection: 'users', role: 'finance' }, 'agents.manage')).toBe(false))
  it('allows finance to record partner payouts', () => expect(canManageModules({ id: 'finance', collection: 'users', role: 'finance' }, 'partners.payout')).toBe(true))
  it('does not let specialists configure runtime', () => expect(canManageModules({ id: 'specialist', collection: 'users', role: 'specialist' }, 'agents.manage')).toBe(false))
  it('never gives customers or unknown roles staff powers', () => {
    for (const role of ['customer', 'partner', 'unknown']) for (const permission of ALL_PERMISSIONS) expect(hasStaffPermission({ collection: 'users', role, permissions: ALL_PERMISSIONS }, permission)).toBe(false)
  })
  it('does not grant a locked account any permission', () => expect(canManageModules({ id: 'admin', collection: 'users', role: 'admin', active: false }, 'agents.manage')).toBe(false))
})
const knowledge: SalesWorkspace['knowledge'] = [{ id: 'k1', kind: 'faq', title: 'Giờ mở cửa', body: '8:00–17:00', status: 'approved', source: 'customer', updatedAt: '2026-11-12' }]
const sales: SalesWorkspace = { id: 'sales', customer: 'customer', name: 'Shop', tone: '', status: 'setup', knowledge, terms: { monthly: 1, includedConversations: 1, extraPerConversation: 0, leadFee: 0, note: '', version: 'v1', acceptedAt: '2026-11-12' }, test: { passed: 4, total: 5, version: knowledgeVersion(knowledge), at: '2026-11-12' }, webEnabled: true, conversations: 0, leads: [], help: [], createdAt: '2026-11-12' }
describe('Sales activation', () => {
  it('requires accepted terms', () => expect(salesReady({ ...sales, terms: null })).toBe(false))
  it('requires an 80% test score', () => { expect(salesReady(sales)).toBe(true); expect(salesReady({ ...sales, test: { ...sales.test as NonNullable<SalesWorkspace['test']>, passed: 3 } })).toBe(false) })
  it('invalidates the test when approved knowledge changes', () => expect(salesReady({ ...sales, knowledge: [{ ...knowledge[0], body: '9:00–18:00' }] })).toBe(false))
  it('requires an active website channel', () => expect(salesReady({ ...sales, webEnabled: false })).toBe(false))
})
describe('Partner isolation', () => {
  const partner = { id: 'p1', skills: ['logo'] } as PartnerProfile
  const offer: PartnerOffer = { id: 'o1', title: 'Logo', brief: 'Brief', budget: 100000, dueAt: '2026-11-13', createdAt: '2026-11-12', service: 'logo', partner: 'p2', status: 'assigned', bids: [], messages: [{ actor: 'p2', name: 'Partner', at: '2026-11-12', text: 'private' }], delivery: { url: 'https://example.com', note: 'private', at: '2026-11-12' }, payout: { amount: 100, status: 'pending', reference: '' }, review: 'private', rating: 5 }
  it('hides another partner’s assigned job', () => expect(partnerCanSeeOffer(partner, offer)).toBe(false))
  it('hides private messages and payment data from open jobs', () => { const projected = publicOffer({ ...offer, status: 'open' }, partner); expect(projected.messages).toEqual([]); expect(projected.payout).toBeNull(); expect(projected.delivery).toBeNull() })
})