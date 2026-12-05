import { needsFeedbackAttention, type OrderFeedback } from '../collections/post-completion-policy'
import { unassignedDepositSince } from '../collections/production-planning-policy'
import { canHandleDataRequests } from '../collections/DataRequests'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import type { PendingWorkItem, PendingWorkResult } from '@/workos/lib/pending-work'
import { pendingTimestamp, sortPendingWork } from '../collections/pending-work-policy'
import { APIError } from '../payload-lite'

type Row = Record<string, unknown>
const str = (value: unknown) => typeof value === 'string' ? value : ''
const ref = (value: unknown) => str(value) || (value && typeof value === 'object' && 'id' in value ? str(value.id) : '')

export async function listPendingWork(): Promise<PendingWorkResult> {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  const payload = await getPayloadClient()
  const canOrders = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'work.manage') || hasStaffPermission(user, 'approvals.manage')
  const canTools = hasStaffPermission(user, 'agents.manage') && hasStaffPermission(user, 'agents.read') && hasStaffPermission(user, 'conversations.manage')
  const canJobs = hasStaffPermission(user, 'work.manage') && hasStaffPermission(user, 'agents.read') && hasStaffPermission(user, 'conversations.manage')
  const canData = canHandleDataRequests(user)
  const staff = canOrders || canTools || canJobs || canData
  const rows = async (collection: string, where?: Record<string, unknown>): Promise<Row[]> =>
    (await payload.find({ collection, where, overrideAccess: true, depth: 0, limit: 0 })).docs
  if (!staff) {
    if (user.role !== 'customer') return { userId: user.id, items: [] }
    for (const collection of ['partner-memberships', 'shop-memberships', 'agent-memberships']) {
      if ((await rows(collection, { userId: { equals: user.id }, active: { equals: true } })).length) return { userId: user.id, items: [] }
    }
  }
  // Staff with unrelated permissions must never fall back to customer access.
  const customer = !staff && user.role === 'customer'
  const orders = canOrders || customer ? (await rows('orders', customer ? { customer: { equals: user.id } } : undefined))
    .filter(o => o.status !== 'canceled' && (!customer || ref(o.customer) === user.id)) : []
  const items: PendingWorkItem[] = []
  const now = Date.now()
  const add = (item: Omit<PendingWorkItem, 'overdue'>) => items.push({ ...item, overdue: !!item.dueAt && Date.parse(item.dueAt) < now })
  const orderLink = (o: Row, review = false) => customer ? `#/app/don-hang/${encodeURIComponent(str(o.code))}${review ? '/sua' : ''}` : `#/admin/${review && hasStaffPermission(user, 'approvals.manage') ? 'duyet' : 'viec'}/${encodeURIComponent(str(o.code))}`
  const depositPayments = canOrders && orders.length ? await rows('payments', { kind: { equals: 'deposit' }, status: { equals: 'paid' } }) : []
  for (const order of orders) {
    if (canOrders && needsFeedbackAttention(order.feedback as OrderFeedback | null)) add({
      id: `feedback:${str(order.id)}`, kind: 'job', title: 'Đánh giá thấp cần xử lý',
      orderCode: str(order.code), customer: ref(order.customer), responsible: ref(order.reviewer) || null,
      responsibleLabel: 'Chuyên viên chăm sóc khách hàng', waitingSince: pendingTimestamp((order.feedback as OrderFeedback).submittedAt),
      dueAt: null, href: '#/admin/hop-thu/viec-cho',
    })
    const unassignedSince = canOrders ? unassignedDepositSince(order, depositPayments, now) : null
    if (unassignedSince) add({
      id: `unassigned:${str(order.id)}`, kind: 'job', title: 'Chưa phân công sau hơn 4 giờ nhận cọc',
      orderCode: str(order.code), customer: ref(order.customer), responsible: null, responsibleLabel: 'Điều phối Studio',
      waitingSince: unassignedSince, dueAt: pendingTimestamp(order.dueAt), href: orderLink(order),
    })
    const input = order.inputRequest && typeof order.inputRequest === 'object' ? order.inputRequest as Row : {}
    if (order.jobState === 'input_required' && !input.a) add({
      id: `question:${str(order.id)}`, kind: 'question', title: 'Trả lời câu hỏi của Studio',
      orderCode: str(order.code), customer: ref(order.customer), responsible: ref(order.customer), responsibleLabel: 'Khách hàng',
      waitingSince: pendingTimestamp(input.t) ?? pendingTimestamp(order.updatedAt), dueAt: null, href: orderLink(order),
    })
    if (canOrders && ['failed', 'awaiting_answer'].includes(str(order.jobState))) add({
      id: `order-job:${str(order.id)}`, kind: 'job', title: 'Đơn hàng cần can thiệp', orderCode: str(order.code),
      customer: ref(order.customer), responsible: ref(order.reviewer) || null, responsibleLabel: ref(order.reviewer) || 'Điều phối Studio',
      waitingSince: pendingTimestamp(order.updatedAt) ?? pendingTimestamp(order.createdAt), dueAt: pendingTimestamp(order.dueAt), href: orderLink(order),
    })
  }
  if (orders.length) {
    const rounds = await rows('review-rounds', { order: { in: orders.map(o => str(o.id)) }, status: { equals: 'pending' } })
    for (const round of rounds) {
      const order = orders.find(o => str(o.id) === ref(round.order))
      if (!order || Number(round.version) !== Number(order.version) || round.status !== 'pending' || !['internal_qc', 'client'].includes(str(round.stage))) continue
      if (customer && round.stage !== 'client') continue
      add({ id: `review:${str(round.id)}`, kind: 'review', title: round.stage === 'client' ? 'Vòng duyệt khách hàng' : 'Vòng kiểm duyệt nội bộ',
        orderCode: str(order.code), customer: ref(order.customer), responsible: round.stage === 'client' ? ref(order.customer) : ref(order.reviewer) || null,
        responsibleLabel: round.stage === 'client' ? 'Khách hàng' : ref(order.reviewer) || 'Nhân sự duyệt QC',
        waitingSince: pendingTimestamp(round.createdAt), dueAt: pendingTimestamp(round.dueAt), href: orderLink(order, true) })
    }
  }
  if (canJobs || canTools) {
    const tasks = await rows('work-requests')
    if (canJobs) for (const task of tasks) {
      if (!['failed', 'awaiting_answer'].includes(str(task.status))) continue
      add({ id: `job:${str(task.id)}`, kind: 'job', title: str(task.title), customer: ref(task.customer), responsible: null,
        responsibleLabel: 'Điều phối Studio', waitingSince: pendingTimestamp(task.updatedAt) ?? pendingTimestamp(task.createdAt), dueAt: null,
        href: `#/admin/hop-thu/${encodeURIComponent(ref(task.conversation))}/${encodeURIComponent(str(task.id))}` })
    }
    const runs = await rows('agent-runs')
    if (canJobs) for (const run of runs) {
      if (!['failed', 'awaiting_answer'].includes(str(run.status))) continue
      const task = tasks.find(t => str(t.id) === ref(run.workRequest))
      if (task || ref(run.workRequest)) continue
      // A later retry in the same order/agent scope supersedes a standalone failure.
      if (runs.some(other => other.id !== run.id && ref(other.agent) === ref(run.agent) &&
        ref(other.order) === ref(run.order) && ref(other.customer) === ref(run.customer) &&
        Date.parse(str(other.createdAt)) > Date.parse(str(run.createdAt)))) continue
      add({ id: `run:${str(run.id)}`, kind: 'job', title: 'Lượt chạy cần can thiệp', customer: ref(run.customer),
        responsible: ref(run.actor) || null, responsibleLabel: ref(run.actor) || 'Điều phối Studio',
        waitingSince: pendingTimestamp(run.completedAt) ?? pendingTimestamp(run.createdAt), dueAt: null,
        href: '#/admin/trung-tam-agent' })
    }
    if (canTools) {
      for (const call of await rows('tool-calls', { status: { equals: 'pending' } })) {
        if (call.status !== 'pending') continue
        const run = runs.find(r => str(r.id) === ref(call.run))
        const task = tasks.find(t => str(t.id) === ref(run?.workRequest))
        const order = orders.find(o => str(o.id) === ref(run?.order))
        add({ id: `tool:${str(call.id)}`, kind: 'tool', title: 'Phê duyệt công cụ', customer: ref(task?.customer) || ref(order?.customer) || ref(run?.customer),
          orderCode: str(order?.code) || undefined, responsible: null, responsibleLabel: 'Quản trị công cụ',
          waitingSince: pendingTimestamp(call.createdAt), dueAt: null, href: `#/admin/trung-tam-agent/${encodeURIComponent(str(call.id))}` })
      }
    }
  }
  if (canData) for (const request of await rows('data-requests', { kind: { equals: 'delete' }, status: { equals: 'open' } })) {
    if (request.kind !== 'delete' || request.status !== 'open') continue
    add({ id: `data-request:${str(request.id)}`, kind: 'data-request', title: 'Yêu cầu xóa tài khoản',
      customer: ref(request.customer), responsible: null, responsibleLabel: 'Quản trị dữ liệu Studio',
      waitingSince: pendingTimestamp(request.createdAt), dueAt: null, href: '#/admin/hop-thu/viec-cho' })
  }
  const ids = [...new Set(items.flatMap(item => [item.customer, item.responsible ?? '']).filter(Boolean))]
  const profiles = staff && ids.length ? await rows('users', { id: { in: ids } }) : []
  for (const item of items) {
    const profile = profiles.find(p => str(p.id) === item.customer)
    item.customerLabel = str(profile?.businessName) || str(profile?.name) || item.customer
    if (item.responsible) {
      const owner = profiles.find(p => str(p.id) === item.responsible)
      item.responsibleLabel = str(owner?.name) || str(owner?.businessName) || item.responsibleLabel
    }
  }
  return { userId: user.id, items: sortPendingWork(items) }
}
