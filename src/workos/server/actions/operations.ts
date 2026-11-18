import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { operationsReport } from '@/workos/lib/operations-report'
import { APIError } from '../payload-lite'

export async function getOperationsReport() {
  const u = await appAuth.currentUser()
  if (!u || u.active === false || !hasStaffPermission(u, 'dashboard.view')) throw new APIError('Bạn chưa được cấp quyền.', 403)
  const payload = await getPayloadClient()
  const rows = async (collection: string) => (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs
  const [tasks, orders, runs, credits, messages, assets, agents] = await Promise.all([rows('work-requests'), rows('orders'), rows('agent-runs'), hasStaffPermission(u, 'finance.read') || hasStaffPermission(u, 'customers.credit') ? rows('credit-transactions') : Promise.resolve(null), rows('messages'), rows('order-assets'), rows('agent-configs')])
  const report = operationsReport(
    tasks.map(t => ({ ...t, deliveryVerified: messages.some(m => m.id === `work-delivery-${t.id}` && m.customer === t.customer && m.conversation === t.conversation && Boolean(m.text?.trim())) })),
    orders.map(o => ({ ...o, deliveryVerified: o.status !== 'canceled' && ['accepted','completed'].includes(o.jobState) && o.paid >= o.total && assets.some(a => a.order === o.id && a.kind === 'original' && a.storagePath) })),
    runs, credits ?? [],
  )
  const deliveries = report.deliveries.map(d => ({ ...d, agentName: d.agent ? String(agents.find(a => a.id === d.agent)?.name || 'Agent đã ngừng dùng') : 'Chưa gắn agent' }))
  return { ...report, deliveries, creditBalanceVnd: credits ? report.creditBalanceVnd : null }
}

export async function inviteAgentOperator(input: unknown) {
  const u = await appAuth.currentUser()
  if (!u || u.active === false || !hasStaffPermission(u, 'team.manage')) throw new APIError('Bạn chưa được cấp quyền.', 403)
  const data = z.object({ name: z.string().trim().min(2).max(160), email: z.string().trim().toLowerCase().email(), password: z.string().min(12).max(200), agent: z.string().min(1) }).parse(input)
  const payload = await getPayloadClient()
  await payload.findByID({ collection: 'agent-configs', id: data.agent, overrideAccess: true, depth: 0 })
  const found = await payload.find({ collection: 'users', where: { email: { equals: data.email } }, overrideAccess: true, depth: 0, limit: 1 })
  if (found.docs.length) throw new APIError('Email đã có tài khoản; dùng email mới cho người vận hành.', 409)
  const account = await payload.create({ collection: 'users', data: { name: data.name, email: data.email, password: data.password, role: 'customer', active: false }, overrideAccess: true, depth: 0 })
  await payload.create({ collection: 'agent-memberships', data: { id: account.id, userId: account.id, agent: data.agent, active: true, createdBy: u.id }, overrideAccess: true, depth: 0 })
  await payload.update({ collection: 'users', id: account.id, data: { active: true }, overrideAccess: true, depth: 0 })
  return { ok: true }
}

export async function listAgentOperators() {
  const u = await appAuth.currentUser()
  if (!u || !hasStaffPermission(u, 'team.manage')) throw new APIError('Bạn chưa được cấp quyền.', 403)
  const payload = await getPayloadClient()
  const memberships = (await payload.find({ collection: 'agent-memberships', overrideAccess: true, limit: 0, depth: 0 })).docs
  return Promise.all(memberships.map(async m => { const profile = await payload.findByID({ collection: 'users', id: m.userId, overrideAccess: true, depth: 0 }); return { id: m.id as string, name: profile.name as string, email: profile.email as string, agent: m.agent as string, active: m.active === true && profile.active !== false } }))
}
export async function setAgentOperator(input: unknown) {
  const u = await appAuth.currentUser()
  if (!u || !hasStaffPermission(u, 'team.manage')) throw new APIError('Bạn chưa được cấp quyền.', 403)
  const data = z.object({ id: z.string(), active: z.boolean() }).parse(input)
  const payload = await getPayloadClient()
  const member = await payload.findByID({ collection: 'agent-memberships', id: data.id, overrideAccess: true, depth: 0 })
  await payload.update({ collection: 'agent-memberships', id: member.id, data: { active: data.active }, overrideAccess: true, depth: 0 })
  return { ok: true }
}