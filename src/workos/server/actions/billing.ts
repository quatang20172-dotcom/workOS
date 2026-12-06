import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import { isClosedPeriod, periodOf, salesInvoiceAmount, type AgentCreditClosing, type SalesInvoice } from '@/workos/lib/billing'
import { serviceCosts } from '@/workos/lib/agent-costs'
import type { AgentRun, SalesWorkspace } from '@/workos/lib/modules'
import { APIError } from '../payload-lite'

async function staff(permission: StaffPermission) {
  const u = await appAuth.currentUser()
  if (!u || u.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (!hasStaffPermission(u, permission)) throw new APIError('Bạn chưa được cấp quyền.', 403)
  return u
}
async function rows<T>(collection: string) { return (await (await getPayloadClient()).find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as T[] }
const period = z.string().regex(/^\d{4}-\d{2}$/)

/** Shop owners see their own invoices; finance staff see all. */
export async function listSalesInvoices() {
  const u = await appAuth.currentUser()
  if (!u || u.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (u.role === 'agent') throw new APIError('Tài khoản agent không được xem hóa đơn cửa hàng.', 403)
  const all = await rows<SalesInvoice>('sales-invoices')
  const mine = hasStaffPermission(u, 'finance.read') ? all : all.filter(i => i.customer === String(u.id))
  return mine.sort((a, b) => b.period.localeCompare(a.period))
}
export async function previewSalesBilling(input: unknown) {
  await staff('finance.read')
  const p = period.parse(input)
  const invoices = await rows<SalesInvoice>('sales-invoices')
  return (await rows<SalesWorkspace>('sales-workspaces')).filter(s => s.terms?.acceptedAt).map(s => {
    const usage = { conversations: s.monthlyConversations?.[p] ?? 0, leads: s.leads.filter(l => periodOf(l.createdAt) === p).length }
    return { workspace: s.id, shopName: s.name, period: p, ...usage, ...salesInvoiceAmount(s.terms!, usage), invoiced: invoices.some(i => i.id === `sales-${s.id}-${p}`) }
  })
}
export async function issueSalesInvoice(input: unknown) {
  const u = await staff('finance.manage')
  const data = z.object({ workspace: z.string().min(1), period }).parse(input)
  if (!isClosedPeriod(data.period)) throw new APIError('Chỉ lập hóa đơn cho tháng đã kết thúc.', 400)
  const s = (await rows<SalesWorkspace>('sales-workspaces')).find(w => w.id === data.workspace)
  if (!s?.terms?.acceptedAt) throw new APIError('Shop chưa chấp nhận điều khoản phí.', 409)
  const id = `sales-${s.id}-${data.period}`
  const payload = await getPayloadClient()
  if ((await rows<SalesInvoice>('sales-invoices')).some(i => i.id === id)) throw new APIError('Tháng này đã lập hóa đơn.', 409)
  const usage = { conversations: s.monthlyConversations?.[data.period] ?? 0, leads: s.leads.filter(l => periodOf(l.createdAt) === data.period).length }
  const invoice: SalesInvoice = { id, workspace: s.id, customer: s.customer, shopName: s.name, period: data.period, termsVersion: s.terms.version, monthly: s.terms.monthly, conversations: usage.conversations, includedConversations: s.terms.includedConversations, leads: usage.leads, ...salesInvoiceAmount(s.terms, usage), status: 'issued', reference: '', createdAt: new Date().toISOString(), createdBy: String(u.id) }
  await payload.create({ collection: 'sales-invoices', data: invoice, overrideAccess: true, depth: 0 })
  return invoice
}
export async function markSalesInvoicePaid(input: unknown) {
  const u = await staff('finance.manage')
  const data = z.object({ id: z.string().min(1), reference: z.string().trim().min(3).max(160) }).parse(input)
  const invoice = (await rows<SalesInvoice>('sales-invoices')).find(i => i.id === data.id)
  if (!invoice || invoice.status !== 'issued') throw new APIError('Hóa đơn không còn chờ thanh toán.', 409)
  await (await import('../document-safety.server')).compareDocument('sales-invoices', invoice, { ...invoice, status: 'paid', reference: data.reference, paidAt: new Date().toISOString() })
  void u
  return { ok: true }
}

export async function listAgentCreditClosings() {
  await staff('finance.read')
  return (await rows<AgentCreditClosing>('agent-credit-closings')).sort((a, b) => b.period.localeCompare(a.period))
}
/** Freezes a finished month's agent usage so later edits or reruns cannot rewrite the settled figure. */
export async function closeAgentCreditPeriod(input: unknown) {
  const u = await staff('finance.manage')
  const p = period.parse(input)
  if (!isClosedPeriod(p)) throw new APIError('Chỉ chốt credit cho tháng đã kết thúc.', 400)
  const id = `agent-credit-${p}`
  if ((await rows<AgentCreditClosing>('agent-credit-closings')).some(c => c.id === id)) throw new APIError('Tháng này đã chốt.', 409)
  const runs = (await rows<AgentRun>('agent-runs')).filter(r => r.status !== 'running' && periodOf(r.createdAt) === p)
  if (runs.length === 0) throw new APIError('Tháng này chưa có lượt chạy agent.', 400)
  const services = serviceCosts(runs)
  const closing: AgentCreditClosing = { id, period: p, runs: runs.length, tokens: services.reduce((s, g) => s + g.tokens, 0), estimatedCredits: services.reduce((s, g) => s + g.estimatedCredits, 0), confirmedCredits: services.reduce((s, g) => s + g.confirmedCredits, 0), remoteUsd: services.reduce((s, g) => s + g.remoteUsd, 0), unknownRuns: services.reduce((s, g) => s + g.unknown, 0), services, closedBy: String(u.id), closedAt: new Date().toISOString() }
  await (await getPayloadClient()).create({ collection: 'agent-credit-closings', data: closing, overrideAccess: true, depth: 0 })
  return closing
}
