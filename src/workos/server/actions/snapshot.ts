// @ts-nocheck -- ported verbatim from the Figma Make source; types came from generated CMS types.
import { effectiveQuoteStatus } from '../collections/quote-lifecycle'
import { aiBudgetSchema, type AiBudgetSettings } from '@/workos/lib/ai-budget'


import { sortReviewTimecodes } from '@/workos/lib/review-timecode'
import { serviceBriefForm } from '@/workos/lib/brief-templates'
import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffRole } from '@/workos/lib/staffPermissions'
import type { ResourceRecommendation } from '@/workos/actions/resources'

type SnapshotPrice = {
  items: { label: string; quantity: number; unitPrice: number; amount: number }[]
  subtotal: number
  discount: number
  total: number
  depositPct: number
  depositAmount: number
}

type SnapshotSettings = AiBudgetSettings & {
  notificationOutbox?: import('@/workos/lib/notification-outbox').OutboxSettings
  taxId?: string; supportContact?: string; notificationDefaults?: { draft: boolean; payment: boolean; marketing: boolean }
  depositPct: number; smallOrder: number; extraRevision: number; qrTtlMin: number; quoteTtlH: number
  modelBudgetPct: number; gateway: 'payOS' | 'SePay'; bankName: string; bankAccount: string
  accountName: string; businessName: string; hours: string; aiEnabled: boolean
}

export type CustomerSnapshot = {
  authenticated: true
  kind: 'customer'
  catalog: (import('@/workos/lib/services').ManagedService & { active: boolean })[]
  user: { id: string; email: string; name: string; businessName: string; phone: string; onboarded?: boolean }
  settings: SnapshotSettings
  customer: {
    notifications?: { draft: boolean; payment: boolean; marketing: boolean }
    goal7Days?: string
    id: string; name: string; contact: string; email: string; phone: string; industry: string; taxId: string
    channel: 'email' | 'zalo' | 'phone'; createdAt: number; tags: string[]; note: string
    plan?: { code: string; renewAt: number }
  }
  quotes: {
    packageSnapshot?: import('@/workos/lib/sme-packages').PackageSnapshot | null
    briefAnswers?: import('@/workos/lib/brief-form').BriefAnswers; briefFormVersion?: number; briefFormSnapshot?: import('@/workos/lib/brief-form').BriefForm
    code: string; customer: string; service: string; brand: string; style: string
    options: string[]; rush: boolean; price: SnapshotPrice; includedRevisions: number
    promos?: { promotion: string; code: string; name: string; amount: number }[]
    status: 'sent' | 'accepted' | 'expired' | 'rejected'; createdAt: number; expiresAt: number
    orderCode?: string; rejectReason?: string
  }[]
  orders: {
    packageSnapshot?: import('@/workos/lib/sme-packages').PackageSnapshot | null
    briefAnswers?: import('@/workos/lib/brief-form').BriefAnswers; briefFormVersion?: number; briefFormSnapshot?: import('@/workos/lib/brief-form').BriefForm
    reviewRounds?: import('../collections/review-round-policy').ReviewRound[]
    brandKit?: string; brandDigest?: string
    code: string; customer: string; quoteCode: string; service: string; brand: string; style: string
    price: SnapshotPrice; paid: number; status: 'awaiting_deposit' | 'active' | 'awaiting_final' | 'completed' | 'canceled'
    job: 'queued' | 'offered' | 'assigned' | 'running' | 'input_required' | 'submitted' | 'qc_review' | 'pending_approval' | 'client_review' | 'revision_requested' | 'accepted' | 'completed' | 'on_hold' | 'stalled' | 'escalated' | 'canceled' | 'failed'
    reviewer?: string; completedAt?: number; progress: number; version: number; includedRevisions: number; revisionsUsed: number; extraRevisions: number
    revisions: {
      version: number
      annots: {
        proof?: import('@/workos/lib/proof-annotation').ProofContext
        id: number; x: number; y: number; text: string; kind?: 'pin' | 'region' | 'timecode'; timeSec?: number; endSec?: number; page?: number; assetId?: string
        region?: { x: number; y: number; width: number; height: number }
        asset?: number; assetLabel?: string; viewport?: 'desktop' | 'tablet' | 'mobile'
        status?: 'open' | 'in_progress' | 'fixed' | 'confirming' | 'resolved'
        replies?: { id: string; t: number; from: 'client' | 'owner'; text: string; attachment?: import('@/workos/lib/review-attachment').ReviewAttachment }[]
      }[]
      note: string; t: number; capture?: string; captureAsset?: number; viewport?: 'desktop' | 'tablet' | 'mobile'
    }[]
    input?: { q: string; a?: string; t: number }
    rejectNote?: string
    createdAt: number; dueAt: number; lastStep: number
    events: { id: string; t: number; actor: string; text: string; version?: number; internal?: boolean }[]
  }[]
  payments: {
    id: string; customer: string; orderCode?: string; kind: 'deposit' | 'final' | 'revision' | 'plan' | 'resource'
    method: 'qr' | 'credit'; amount: number; ref: string; status: 'pending' | 'paid' | 'expired'
    createdAt: number; expiresAt: number; paidAt?: number; planCode?: string; resourceSlug?: string; resourceName?: string
  }[]
  ledger: { id: string; t: number; customer: string; delta: number; text: string; orderCode?: string }[]
  thread: {
    id: string; customer: string
    messages: { id: string; from: 'ai' | 'me' | 'owner'; text: string; t: number; quoteCode?: string; resources?: ResourceRecommendation[] }[]
    handoff: boolean; takeover: boolean; unread: number; note: string
  }
}

export type AppSnapshot =
  | { authenticated: false }
  | { authenticated: true; kind: 'partner'; user: { id: string; email: string; name: string } }
  | { authenticated: true; kind: 'agent'; user: { id: string; email: string; name: string } }
  | {
      authenticated: true
      kind: 'staff'
      user: { id: string; email: string; name: string; role: StaffRole }
      customers: CustomerSnapshot['customer'][]
      quotes: CustomerSnapshot['quotes']
      orders: CustomerSnapshot['orders']
      payments: CustomerSnapshot['payments']
      ledger: CustomerSnapshot['ledger']
      catalog: {
        briefForm?: import('@/workos/lib/brief-form').BriefForm
        name: string; shortName: string; description: string; slaDays: number; deliverables: { label: string }[]
        code: CustomerSnapshot['quotes'][number]['service']; basePrice: number; rushSurcharge: number
        includedRevisions: number; active: boolean; options: { code: string; label: string; price: number }[]
      }[]
      settings: SnapshotSettings
    }
  | CustomerSnapshot

const relationID = (value: unknown) => String(typeof value === 'object' && value && 'id' in value ? (value as { id: string }).id : value ?? '')
const time = (value: string | null | undefined) => value ? new Date(value).getTime() : Date.now()
const serviceCode = (code?: string): CustomerSnapshot['quotes'][number]['service'] => code || 'post'
// Growth promotions on an open quote (codes and amounts only; staff notes and limits stay server-side).
const promosOf = (quote: { promotions?: unknown }) => Array.isArray(quote.promotions) ? (quote.promotions as { promotion: string; code: string; name: string; amount: number }[]).map(p => ({ promotion: String(p.promotion), code: String(p.code), name: String(p.name), amount: Number(p.amount) || 0 })) : []
const numericID = (value: unknown) => [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)

function buildRevisionsByOrder(docs: any[]) {
  const revisionsByOrder = new Map<string, CustomerSnapshot['orders'][number]['revisions']>()
  for (const comment of docs) {
    const orderID = relationID(comment.order)
    const revisions = revisionsByOrder.get(orderID) ?? []
    let revision = revisions.find((item) => item.version === comment.version)
    if (!revision) {
      revision = { version: comment.version, annots: [], note: '', t: time(comment.createdAt) }
      revisions.push(revision)
      revisionsByOrder.set(orderID, revisions)
    }
    if (comment.kind !== 'timecode' && comment.assetLabel === 'Ghi chú chung' && comment.x === 0 && comment.y === 0) {
      revision.note = comment.text
      continue
    }
    revision.annots.push({
      id: numericID(comment.id),
      x: comment.x,
      y: comment.y,
      text: comment.text,
      kind: comment.kind,
      timeSec: comment.timeSec,
      endSec: comment.endSec,
      ...(typeof comment.page === 'number' ? { page: comment.page } : {}),
      assetId: comment.assetId,
      proof: comment.region?.proof,
      region: comment.region?.width != null && comment.region?.height != null
        ? { x: comment.x, y: comment.y, width: comment.region.width, height: comment.region.height }
        : undefined,
      asset: Number(comment.assetKey) || 0,
      assetLabel: comment.assetLabel,
      viewport: comment.viewport,
      status: comment.status,
      replies: (comment.replies ?? []).map((reply: any) => ({
        id: String(reply.id ?? numericID(`${comment.id}-${reply.sentAt}`)),
        t: time(reply.sentAt),
        from: reply.from,
        text: reply.text,
        attachment: reply.attachment,
      })),
    })
    const capture = comment.capture
    if (capture && typeof capture === 'object' && capture.url) revision.capture = capture.url
  }
  for (const revisions of revisionsByOrder.values()) {
    for (const revision of revisions) revision.annots = sortReviewTimecodes(revision.annots)
  }
  return revisionsByOrder
}

function normalizeOrderEvents(order: any, includeInternal: boolean): CustomerSnapshot['orders'][number]['events'] {
  const createdTime = time(order.createdAt)
  const stored = Array.isArray(order.events) ? order.events : []
  const base: CustomerSnapshot['orders'][number]['events'] = stored.length
    ? stored
    : [{ id: `init-${order.id}`, t: createdTime, actor: 'system', text: `Khởi tạo đơn hàng ${order.code}` }]
  return includeInternal ? base : base.filter((e) => !e.internal)
}

export async function getAppSnapshot(): Promise<AppSnapshot> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false) return { authenticated: false }
  if (user.role === 'agent') return { authenticated: true, kind: 'agent', user: { id: user.id, email: user.email, name: user.name } }
  const membershipPayload = await getPayloadClient()
  const memberships = await membershipPayload.find({ collection: 'partner-memberships', where: { and: [{ userId: { equals: user.id } }, { active: { equals: true } }] }, overrideAccess: true, depth: 0, limit: 1 })
  if (memberships.docs.length) return { authenticated: true, kind: 'partner', user: { id: user.id, email: user.email, name: user.name } }
  if (user.role !== 'customer') {
    const payload = await getPayloadClient()
    const canCustomers = hasStaffPermission(user, 'customers.read')
    const canWork = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'orders.read') || hasStaffPermission(user, 'approvals.manage')
    const canQuotes = hasStaffPermission(user, 'work.read') || hasStaffPermission(user, 'approvals.manage')
    const canFinance = hasStaffPermission(user, 'finance.read') || hasStaffPermission(user, 'finance.manage')
    const canCredits = canFinance || hasStaffPermission(user, 'customers.credit')
    const [servicesResult, plansResult, settingsResult, customersResult, quotesResult, ordersResult, paymentsResult, creditsResult, reviewsResult] = await Promise.all([
      payload.find({ collection: 'services', limit: 100, depth: 0, overrideAccess: false }),
      payload.find({ collection: 'plans', limit: 20, depth: 0, overrideAccess: false }),
      payload.findGlobal({ slug: 'studio-settings', depth: 0, user, overrideAccess: false }),
      canCustomers
        ? payload.find({ collection: 'users', where: { role: { equals: 'customer' } }, limit: 0, sort: '-createdAt', depth: 0, user, overrideAccess: false })
        : Promise.resolve({ docs: [] }),
      canQuotes
        ? payload.find({ collection: 'quotes', limit: 0, sort: '-createdAt', depth: 0, user, overrideAccess: false })
        : Promise.resolve({ docs: [] }),
      canWork
        ? payload.find({ collection: 'orders', limit: 0, sort: '-createdAt', depth: 0, user, overrideAccess: false })
        : Promise.resolve({ docs: [] }),
      canFinance
        ? payload.find({ collection: 'payments', limit: 0, sort: '-createdAt', depth: 0, user, overrideAccess: false })
        : Promise.resolve({ docs: [] }),
      canCredits
        ? payload.find({ collection: 'credit-transactions', limit: 0, sort: '-createdAt', depth: 0, user, overrideAccess: false })
        : Promise.resolve({ docs: [] }),
      canWork
        ? payload.find({ collection: 'review-comments', limit: 0, sort: 'createdAt', depth: 1, overrideAccess: true })
        : Promise.resolve({ docs: [] }),
    ])
    const staffRevisionsByOrder = buildRevisionsByOrder(reviewsResult.docs)
    const serviceByID = new Map(servicesResult.docs.map((service) => [String(service.id), service]))
    const planByID = new Map(plansResult.docs.map((plan) => [String(plan.id), plan]))
    const quoteByID = new Map(quotesResult.docs.map((quote) => [String(quote.id), quote]))
    const orderCodeByID = new Map(ordersResult.docs.map((order) => [String(order.id), order.code]))
    const priceOf = (quote: (typeof quotesResult.docs)[number]): SnapshotPrice => {
      const service = serviceByID.get(relationID(quote.service))
      const base = (quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null)?.price ?? service?.basePrice ?? Math.max(0, quote.subtotal - (quote.options ?? []).reduce((sum, option) => sum + option.price, 0))
      const items = [
        { label: (quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null)?.name ?? service?.name ?? 'Dịch vụ', quantity: 1, unitPrice: base, amount: base },
        ...(quote.options ?? []).map((option) => ({ label: option.label, quantity: 1, unitPrice: option.price, amount: option.price })),
      ]
      const gross = Number(quote.grossTotal ?? quote.total) || 0, discount = Math.max(0, Number(quote.discount) || 0)
      const rushAmount = Math.max(0, gross - quote.subtotal)
      if (rushAmount) items.push({ label: 'Giao gấp', quantity: 1, unitPrice: rushAmount, amount: rushAmount })
      return {
        items, subtotal: gross, discount, total: quote.total,
        depositPct: quote.total ? Math.round((quote.depositAmount / quote.total) * 100) : 0,
        depositAmount: quote.depositAmount,
      }
    }
    const customers = customersResult.docs.map((customer) => ({
      id: String(customer.id),
      name: customer.businessName || customer.name,
      contact: customer.name,
      email: customer.email,
      phone: customer.phone ?? '',
      goal7Days: customer.goal7Days ?? '',
      industry: customer.industry ?? '',
      taxId: customer.taxId ?? '',
      notifications: { draft: customer.notificationPreferences?.draft ?? true, payment: customer.notificationPreferences?.payment ?? true, marketing: customer.notificationPreferences?.marketing ?? false },
      channel: customer.preferredChannel ?? 'email',
      createdAt: time(customer.createdAt),
      tags: Array.isArray(customer.tags) ? customer.tags : [],
      note: typeof customer.note === 'string' ? customer.note : '',
    }))
    const quotes = quotesResult.docs.map((quote) => {
      const service = serviceByID.get(relationID(quote.service))
      return {
        code: quote.code,
        customer: relationID(quote.customer),
        service: serviceCode(service?.code),
        brand: quote.brand,
        packageSnapshot: quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null,
      style: quote.brief, briefAnswers: quote.briefAnswers, briefFormVersion: quote.briefFormVersion, briefFormSnapshot: quote.briefFormSnapshot,
        options: (quote.options ?? []).map((option) => option.code),
        rush: Boolean(quote.rush),
        price: priceOf(quote), promos: promosOf(quote),
        includedRevisions: quote.includedRevisions,
        status: effectiveQuoteStatus(quote),
        createdAt: time(quote.createdAt),
        expiresAt: time(quote.expiresAt),
        orderCode: orderCodeByID.get(relationID(quote.order)),
        rejectReason: quote.rejectionReason ?? undefined,
      }
    })
    const roundResult = ordersResult.docs.length ? await payload.find({ collection: 'review-rounds', where: { order: { in: ordersResult.docs.map(order => String(order.id)) } }, limit: 0, depth: 0, overrideAccess: true }) : { docs: [] }
    const orders = ordersResult.docs.map((order) => {
      const quote = quoteByID.get(relationID(order.quote))
      const service = serviceByID.get(relationID(order.service))
      const fallback: SnapshotPrice = {
        items: [{ label: service?.name ?? 'Dịch vụ', quantity: 1, unitPrice: order.total, amount: order.total }],
        subtotal: order.total, discount: 0, total: order.total,
        depositPct: order.total < 500_000 ? 100 : 50,
        depositAmount: order.total < 500_000 ? order.total : Math.round(order.total * 0.5),
      }
      return {
        code: order.code,
        customer: relationID(order.customer),
        quoteCode: quote?.code ?? '',
        service: serviceCode(service?.code),
        brand: order.brand,
        brandKit: relationID(order.brandKit) || undefined,
        brandDigest: order.brandDigest || undefined,
        reviewRounds: roundResult.docs.filter(r => r.order === order.id).map(r => ({ id: r.id, order: r.order, version: r.version, stage: r.stage, status: r.status, dueAt: r.dueAt, minorChangesStatus: r.minorChangesStatus })),
        packageSnapshot: order.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null,
      style: order.brief, briefAnswers: order.briefAnswers, briefFormVersion: order.briefFormVersion, briefFormSnapshot: order.briefFormSnapshot,
        price: quote ? priceOf(quote) : fallback,
        paid: order.paid,
        status: order.status,
        job: order.jobState,
        progress: ['submitted', 'qc_review', 'pending_approval', 'client_review', 'accepted', 'completed'].includes(order.jobState) ? 100 : order.jobState === 'running' ? 50 : 0,
        version: order.version,
        reviewer: relationID(order.reviewer) || undefined,
        completedAt: order.completedAt ? time(order.completedAt) : undefined,
        includedRevisions: order.includedRevisions,
        revisionsUsed: order.usedRevisions,
        extraRevisions: order.extraRevisions,
        revisions: staffRevisionsByOrder.get(String(order.id)) ?? [],
        input: order.inputRequest ?? undefined,
        rejectNote: order.internalNote ?? undefined,
        createdAt: time(order.createdAt),
        dueAt: time(order.dueAt),
        lastStep: time(order.updatedAt),
        events: normalizeOrderEvents(order, true),
      }
    })
    const payments = paymentsResult.docs.map((payment) => ({
      id: String(payment.id),
      customer: relationID(payment.customer),
      orderCode: orderCodeByID.get(relationID(payment.order)),
      kind: payment.kind,
      method: payment.method === 'credit' ? 'credit' as const : 'qr' as const,
      amount: payment.amount,
      ref: payment.reference,
      status: payment.status === 'failed' ? 'expired' as const : payment.status,
      createdAt: time(payment.createdAt),
      expiresAt: time(payment.expiresAt),
      paidAt: payment.paidAt ? time(payment.paidAt) : undefined,
      planCode: planByID.get(relationID(payment.plan))?.code,
    }))
    const ledger = creditsResult.docs.map((entry) => ({
      id: String(entry.id),
      t: time(entry.createdAt),
      customer: relationID(entry.customer),
      delta: entry.amount,
      text: entry.text,
      orderCode: orderCodeByID.get(relationID(entry.order)),
    }))
    const catalog = servicesResult.docs.map((service) => ({
      briefForm: serviceBriefForm(service.code, service.briefForm),
      code: serviceCode(service.code), name: service.name, shortName: service.shortName, description: service.description, slaDays: service.slaDays, deliverables: service.deliverables ?? [],
      basePrice: service.basePrice,
      rushSurcharge: service.rushSurcharge,
      includedRevisions: service.includedRevisions,
      active: Boolean(service.active),
      options: (service.options ?? []).map((option) => ({ code: option.code, label: option.label, price: option.price })),
    }))
    return {
      authenticated: true,
      kind: 'staff',
      user: { id: user.id, email: user.email, name: user.name, role: user.role as StaffRole },
      customers,
      quotes,
      orders,
      payments,
      ledger,
      catalog,
      settings: { ...settingsResult, ...aiBudgetSchema.parse(settingsResult) },
    }
  }

  const payload = await getPayloadClient()
  const [servicesResult, plansResult, settingsResult, quotesResult, ordersResult, paymentsResult, subscriptionsResult, creditsResult, reviewsResult, conversationsResult, messagesResult, resourcePurchasesResult, digitalProductsResult] = await Promise.all([
    payload.find({ collection: 'services', limit: 100, depth: 0, overrideAccess: false }),
    payload.find({ collection: 'plans', limit: 20, depth: 0, overrideAccess: false }),
    payload.findGlobal({ slug: 'studio-settings', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'quotes', limit: 100, sort: '-createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'orders', limit: 100, sort: '-createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'payments', limit: 100, sort: '-createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'subscriptions', limit: 1, depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'credit-transactions', limit: 200, sort: '-createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'review-comments', limit: 500, sort: 'createdAt', depth: 1, user, overrideAccess: false }),
    payload.find({ collection: 'conversations', limit: 0, sort: '-lastMessageAt,id', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'messages', limit: 200, sort: 'createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'digital-purchases' as never, limit: 100, depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'digital-products' as never, limit: 100, depth: 0, user, overrideAccess: false }),
  ])

  const serviceByID = new Map(servicesResult.docs.map((service) => [String(service.id), service]))
  const planByID = new Map(plansResult.docs.map((plan) => [String(plan.id), plan]))
  const quoteByID = new Map(quotesResult.docs.map((quote) => [String(quote.id), quote]))
  const orderByID = new Map(ordersResult.docs.map((order) => [String(order.id), order]))
  const priceOf = (quote: (typeof quotesResult.docs)[number]): SnapshotPrice => {
    const service = serviceByID.get(relationID(quote.service))
    const base = (quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null)?.price ?? service?.basePrice ?? Math.max(0, quote.subtotal - (quote.options ?? []).reduce((sum, option) => sum + option.price, 0))
    const items = [
      { label: (quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null)?.name ?? service?.name ?? 'Dịch vụ', quantity: 1, unitPrice: base, amount: base },
      ...(quote.options ?? []).map((option) => ({ label: option.label, quantity: 1, unitPrice: option.price, amount: option.price })),
    ]
    const gross = Number(quote.grossTotal ?? quote.total) || 0, discount = Math.max(0, Number(quote.discount) || 0)
    const rushAmount = Math.max(0, gross - quote.subtotal)
    if (rushAmount) items.push({ label: 'Giao gấp', quantity: 1, unitPrice: rushAmount, amount: rushAmount })
    return {
      items,
      subtotal: gross,
      discount,
      total: quote.total,
      depositPct: quote.total ? Math.round((quote.depositAmount / quote.total) * 100) : 0,
      depositAmount: quote.depositAmount,
    }
  }
  const fallbackPrice = (total: number, label: string): SnapshotPrice => ({
    items: [{ label, quantity: 1, unitPrice: total, amount: total }],
    subtotal: total, discount: 0, total, depositPct: total < 500_000 ? 100 : 50,
    depositAmount: total < 500_000 ? total : Math.round(total * 0.5),
  })
  const revisionsByOrder = buildRevisionsByOrder(reviewsResult.docs)

  const roundResult = ordersResult.docs.length ? await payload.find({ collection: 'review-rounds', where: { and: [{ order: { in: ordersResult.docs.map(order => String(order.id)) } }, { stage: { equals: 'client' } }] }, limit: 0, depth: 0, overrideAccess: true }) : { docs: [] }
  const orders = ordersResult.docs.map((order) => {
    const quote = quoteByID.get(relationID(order.quote))
    const service = serviceByID.get(relationID(order.service))
    return {
      code: order.code,
      customer: user.id,
      quoteCode: quote?.code ?? '',
      service: serviceCode(service?.code),
      brand: order.brand,
        brandKit: relationID(order.brandKit) || undefined,
        brandDigest: order.brandDigest || undefined,
        reviewRounds: roundResult.docs.filter(r => r.order === order.id).map(r => ({ id: r.id, order: r.order, version: r.version, stage: r.stage, status: r.status, dueAt: r.dueAt, minorChangesStatus: r.minorChangesStatus })),
      packageSnapshot: order.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null,
      style: order.brief, briefAnswers: order.briefAnswers, briefFormVersion: order.briefFormVersion, briefFormSnapshot: order.briefFormSnapshot,
      price: quote ? priceOf(quote) : fallbackPrice(order.total, service?.name ?? 'Dịch vụ'),
      paid: order.paid,
      status: order.status,
      job: order.jobState,
      progress: ['submitted', 'qc_review', 'pending_approval', 'client_review', 'accepted', 'completed'].includes(order.jobState) ? 100 : order.jobState === 'running' ? 50 : 0,
      version: order.version,
      reviewer: relationID(order.reviewer) || undefined,
      completedAt: order.completedAt ? time(order.completedAt) : undefined,
      includedRevisions: order.includedRevisions,
      revisionsUsed: order.usedRevisions,
      extraRevisions: order.extraRevisions,
      revisions: revisionsByOrder.get(String(order.id)) ?? [],
      input: order.inputRequest ?? undefined,
      createdAt: time(order.createdAt),
      dueAt: time(order.dueAt),
      lastStep: time(order.updatedAt),
      events: normalizeOrderEvents(order, false),
    }
  })
  const orderCodeByID = new Map(ordersResult.docs.map((order) => [String(order.id), order.code]))
  const quotes = quotesResult.docs.map((quote) => {
    const service = serviceByID.get(relationID(quote.service))
    const orderCode = orderCodeByID.get(relationID(quote.order))
    return {
      code: quote.code,
      customer: user.id,
      service: serviceCode(service?.code),
      brand: quote.brand,
      packageSnapshot: quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot | null,
      style: quote.brief, briefAnswers: quote.briefAnswers, briefFormVersion: quote.briefFormVersion, briefFormSnapshot: quote.briefFormSnapshot,
      options: (quote.options ?? []).map((option) => option.code),
      rush: Boolean(quote.rush),
      price: priceOf(quote), promos: promosOf(quote),
      includedRevisions: quote.includedRevisions,
      status: effectiveQuoteStatus(quote),
      createdAt: time(quote.createdAt),
      expiresAt: time(quote.expiresAt),
      orderCode,
      rejectReason: quote.rejectionReason ?? undefined,
    }
  })
  const quoteCodeByID = new Map(quotesResult.docs.map((quote) => [String(quote.id), quote.code]))
  const resourcePurchaseByID = new Map(resourcePurchasesResult.docs.map((row) => {
    const purchase = row as unknown as { id: string | number; product: unknown }
    return [String(purchase.id), purchase] as const
  }))
  const digitalProductByID = new Map(digitalProductsResult.docs.map((row) => {
    const product = row as unknown as { id: string | number; slug: string; name: string }
    return [String(product.id), product] as const
  }))
  const payments = paymentsResult.docs.map((payment) => ({
    id: String(payment.id),
    customer: user.id,
    orderCode: orderCodeByID.get(relationID(payment.order)),
    kind: payment.kind,
    method: payment.method === 'credit' ? 'credit' as const : 'qr' as const,
    amount: payment.amount,
    ref: payment.reference,
    status: payment.status === 'failed' ? 'expired' as const : payment.status,
    createdAt: time(payment.createdAt),
    expiresAt: time(payment.expiresAt),
    paidAt: payment.paidAt ? time(payment.paidAt) : undefined,
    planCode: planByID.get(relationID(payment.plan))?.code,
    resourceSlug: digitalProductByID.get(relationID(resourcePurchaseByID.get(relationID(payment.resourcePurchase))?.product))?.slug,
    resourceName: digitalProductByID.get(relationID(resourcePurchaseByID.get(relationID(payment.resourcePurchase))?.product))?.name,
  }))
  const subscription = subscriptionsResult.docs[0]
  const subscriptionPlan = subscription ? planByID.get(relationID(subscription.plan)) : undefined
  const ledger = creditsResult.docs.map((entry) => ({
    id: String(entry.id),
    t: time(entry.createdAt),
    customer: user.id,
    delta: entry.amount,
    text: entry.text,
    orderCode: orderCodeByID.get(relationID(entry.order)),
  }))
  const conversation = conversationsResult.docs[0]
  const conversationIds = new Set(conversationsResult.docs.map(thread => String(thread.id)))
  const messages = messagesResult.docs
    .filter((message) => !conversation || conversationIds.has(relationID(message.conversation)))
    .map((message) => ({
      id: String(message.id),
      from: message.sender === 'client' ? 'me' as const : message.sender === 'owner' ? 'owner' as const : 'ai' as const,
      text: message.text,
      t: time(message.createdAt),
      quoteCode: quoteCodeByID.get(relationID(message.quote)),
      resources: (message.resources ?? []).flatMap((value) => {
        const product = digitalProductByID.get(relationID(value)) as (typeof digitalProductByID extends Map<string, infer T> ? T : never) & {
          summary?: string; price?: number; compareAtPrice?: number | null; discountType?: 'percent' | 'fixed' | null
          discountValue?: number | null; durationDays?: number | null; couponTerms?: string | null; appliesToServices?: unknown[] | null
        } | undefined
        if (!product?.discountType || !product.discountValue || !product.durationDays || product.price == null) return []
        const serviceNames = (product.appliesToServices ?? []).flatMap((service) => {
          const row = serviceByID.get(relationID(service))
          return row ? [row.name] : []
        })
        return [{
          slug: product.slug,
          name: product.name,
          summary: product.summary ?? '',
          price: product.price,
          compareAtPrice: product.compareAtPrice ?? undefined,
          serviceNames,
          discountLabel: product.discountType === 'percent' ? `Giảm ${product.discountValue}%` : `Giảm ${product.discountValue.toLocaleString('vi-VN')}đ`,
          durationDays: product.durationDays,
          terms: product.couponTerms ?? undefined,
        } satisfies ResourceRecommendation]
      }),
    }))

  return {
    authenticated: true,
    kind: 'customer',
    catalog: servicesResult.docs.map(service => ({ ...service, briefForm: serviceBriefForm(service.code, service.briefForm), code: serviceCode(service.code) })),
    user: { onboarded: user.onboarded ?? Boolean(user.name), id: user.id, email: user.email, name: user.name, businessName: user.businessName ?? '', phone: user.phone ?? '' },
    settings: { ...settingsResult, ...aiBudgetSchema.parse(settingsResult) },
    customer: {
      notifications: { draft: user.notificationPreferences?.draft ?? true, payment: user.notificationPreferences?.payment ?? true, marketing: user.notificationPreferences?.marketing ?? false },
      id: user.id, name: user.businessName || user.name, contact: user.name, email: user.email, phone: user.phone ?? '',
      goal7Days: user.goal7Days ?? '',
      industry: user.industry ?? '', taxId: user.taxId ?? '', channel: user.preferredChannel ?? 'email', createdAt: time(user.createdAt), tags: [], note: '',
      plan: subscription && subscriptionPlan && subscription.status !== 'canceled' ? { code: subscriptionPlan.code, renewAt: time(subscription.renewAt) } : undefined,
    },
    quotes,
    orders,
    payments,
    ledger,
    thread: {
      id: user.id,
      customer: user.id,
      messages,
      handoff: Boolean(conversation?.handoff),
      takeover: Boolean(conversation?.takeover),
      unread: messagesResult.docs.filter((message) => message.sender !== 'client' && !message.readAt).length,
      note: '',
    },
  }
}
