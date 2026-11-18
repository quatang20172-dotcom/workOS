import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getModules } from './modules'
import { getOperationsReport, inviteAgentOperator } from './operations'
import { listSalesInvoices } from './billing'
import { getWorkforce } from './workforce'
beforeEach(() => { vi.clearAllMocks();m.currentUser.mockResolvedValue({id:'operator',role:'agent',collection:'users',active:true});m.find.mockImplementation(async ({collection}) => ({docs: collection === 'agent-memberships' ? [{userId:'operator',agent:'a',active:true}] : collection === 'agent-configs' ? [{id:'a',runtime:'rt'},{id:'other',runtime:'other'}] : collection === 'agent-runs' ? [{id:'r',agent:'a',createdAt:'2026-11-15'},{id:'other',agent:'other',createdAt:'2026-11-15'}] : collection === 'runtime-configs' ? [{id:'rt',name:'Runtime',kind:'lovable',status:'connected',createdAt:'2026-11-15',gatewayUrl:'private-host',hasToken:true}] : []})) })
it('returns only linked agent runs and no infrastructure secrets or shop data', async () => {
  const r = await getModules(); expect(r.agents.map(a=>a.id)).toEqual(['a']);expect(r.runs.map(a=>a.id)).toEqual(['r']);expect(r.sales).toEqual([]);expect(r.runtimes[0]).not.toHaveProperty('gatewayUrl');expect(r.runtimes[0]).not.toHaveProperty('hasToken')
})
it('denies unlinked operator access', async () => {m.find.mockResolvedValue({docs:[]});await expect(getModules()).rejects.toThrow('chưa được gắn')})
it('denies operator access to financial dashboard', async () => {await expect(getOperationsReport()).rejects.toThrow('chưa được cấp quyền');expect(m.find).not.toHaveBeenCalled()})
it('denies operator access to invoices', async () => {await expect(listSalesInvoices()).rejects.toThrow('không được xem')})
it('shop owner reads only own invoices', async () => {m.currentUser.mockResolvedValue({id:'shop',role:'customer',collection:'users'});m.find.mockResolvedValue({docs:[{id:'mine',customer:'shop',period:'2026-10'},{id:'other',customer:'other',period:'2026-10'}]});expect((await listSalesInvoices()).map(i=>i.id)).toEqual(['mine'])})
it('non-admin cannot create operator accounts', async () => {await expect(inviteAgentOperator({})).rejects.toThrow('chưa được cấp quyền');expect(m.create).not.toHaveBeenCalled()})
it('operator sees only assigned work and cannot select another customer', async () => {
  m.find.mockImplementation(async ({collection})=>({docs:collection==='agent-memberships'?[{userId:'operator',agent:'a',active:true}]:collection==='work-requests'?[{id:'mine',agent:'a',customer:'c',conversation:'private'},{id:'other',agent:'other'}]:[]}))
  const r=await getWorkforce();expect(r.requests.map(t=>t.id)).toEqual(['mine']);expect(r.requests[0]?.customer).toBe('');expect(r.canReview).toBe(false);await expect(getWorkforce('other-customer')).rejects.toThrow('chưa được cấp quyền')
})
it('verifies chat recipient and a released original before counting a delivery', async () => {
  m.currentUser.mockResolvedValue({id:'admin',role:'admin',collection:'users',active:true})
  const now = new Date().toISOString()
  m.find.mockImplementation(async ({collection}) => ({docs: collection === 'work-requests' ? [
    {id:'real',customer:'c',conversation:'chat',status:'delivered',deliveredAt:now,agent:'a'},
    {id:'wrong',customer:'c',conversation:'chat',status:'delivered',deliveredAt:now},
  ] : collection === 'messages' ? [{id:'work-delivery-real',customer:'c',conversation:'chat',text:'Result'}, {id:'work-delivery-wrong',customer:'other',conversation:'chat',text:'Result'}] : collection === 'orders' ? [
    {id:'released',status:'completed',jobState:'completed',paid:100,total:100,deliveredAt:now},
    {id:'unpaid',status:'active',jobState:'accepted',paid:0,total:100,deliveredAt:now},
  ] : collection === 'order-assets' ? [{order:'released',kind:'original',storagePath:'actual-file'},{order:'unpaid',kind:'original',storagePath:'actual-file'}] : collection === 'agent-configs' ? [{id:'a',name:'Agent A'}] : []}))
  const r = await getOperationsReport()
  expect(r.deliveredMonth).toBe(2)
  expect(r.deliveries.map(d => d.id).sort()).toEqual(['real','released'])
  expect(r.deliveries.find(d => d.id === 'real')?.agentName).toBe('Agent A')
  expect(r.unverifiedDeliveries).toBe(2)
})