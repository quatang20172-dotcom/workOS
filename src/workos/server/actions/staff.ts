import { aiBudgetSchema, type AiBudgetSettings } from '@/workos/lib/ai-budget'
import { readStudioSettingsRaw, writeStudioSettings } from '../collections/settings-cas.server'
import { sectionMutation } from '../collections/settings-cas'
import { settingsChange } from '../collections/admin-settings-policy'
import { sectionValues, type SettingsSection } from '@/workos/lib/admin-settings'
import { SME_PACKAGES, packageBriefForm, smePackage } from '@/workos/lib/sme-packages'
// @ts-nocheck -- ported verbatim from the Figma Make source; types came from generated CMS types.


import { createServiceInput, serviceOptionsInput } from '@/workos/lib/service-input'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, permissionsFor, STAFF_ROLES, type StaffPermission, type StaffRole } from '@/workos/lib/staffPermissions'

type StaffIdentity = {
  id: string
  collection?: string
  role?: string
  permissions?: StaffPermission[] | null
  active?: boolean | null
}

export type ManagedStaff = {
  id: string
  name: string
  email: string
  role: StaffRole
  permissions?: StaffPermission[]
  active: boolean
  skills: string[]
  maxQueue: number
  createdAt: string
}

type StaffInput = Omit<ManagedStaff, 'id' | 'createdAt'> & {
  id?: string
  temporaryPassword?: string
}

const manager = async () => {
  const user = await appAuth.currentUser() as unknown as StaffIdentity | null
  return user && hasStaffPermission(user, 'team.manage') ? user : null
}

const permittedStaff = async (permission: StaffPermission) => {
  const user = await appAuth.currentUser() as unknown as StaffIdentity | null
  return user && hasStaffPermission(user, permission) ? user : null
}

const normalize = (user: {
  id: string
  name: string
  email: string
  role?: string | null
  permissions?: string[] | null
  active?: boolean | null
  skills?: string[] | null
  maxQueue?: number | null
  createdAt: string
}): ManagedStaff => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: STAFF_ROLES.includes(user.role as StaffRole) ? user.role as StaffRole : 'specialist',
  permissions: user.permissions ? permissionsFor(user.role ?? 'specialist', user.permissions) : undefined,
  active: user.active !== false,
  skills: (user.skills ?? []).filter((skill) => typeof skill === 'string' && skill.length > 0),
  maxQueue: user.maxQueue ?? 8,
  createdAt: user.createdAt,
})

export async function listManagedStaff(): Promise<{ ok: true; staff: ManagedStaff[] } | { ok: false; error: string }> {
  const user = await manager()
  if (!user) return { ok: false, error: 'Bạn không có quyền quản lý nhân sự.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'users',
    where: { role: { in: [...STAFF_ROLES] } },
    sort: 'name',
    limit: 100,
    depth: 0,
    user: user as never,
    overrideAccess: false,
  })
  return { ok: true, staff: result.docs.map((record) => normalize(record as never)) }
}

export async function saveManagedStaff(input: StaffInput): Promise<{ ok: true; staff: ManagedStaff } | { ok: false; error: string }> {
  const actor = await manager()
  if (!actor) return { ok: false, error: 'Bạn không có quyền quản lý nhân sự.' }
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  if ((input.role === 'admin' || input.permissions?.includes('team.manage')) && actor.role !== 'admin') return { ok: false, error: 'Chỉ admin được cấp quyền quản trị.' }
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !STAFF_ROLES.includes(input.role)) return { ok: false, error: 'Thông tin nhân sự chưa hợp lệ.' }
  const payload = await getPayloadClient()
  const found = await payload.find({
    collection: 'users',
    where: input.id ? { id: { equals: input.id } } : { email: { equals: email } },
    limit: 1,
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  const existing = found.docs[0]
  if (!input.id && existing) return { ok: false, error: 'Email đã có tài khoản; chọn nhân sự hiện tại để chỉnh sửa.' }
  if (input.id && !existing) return { ok: false, error: 'Không tìm thấy nhân sự.' }
  const collision = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true })
  if (collision.docs[0] && String(collision.docs[0].id) !== String(existing?.id)) return { ok: false, error: 'Email đã thuộc tài khoản khác.' }
  if (existing?.role === 'admin' && (input.role !== 'admin' || !input.active)) {
    const admins = await payload.count({
      collection: 'users',
      where: { and: [{ role: { equals: 'admin' } }, { active: { equals: true } }] },
      user: actor as never,
      overrideAccess: false,
    })
    if (admins.totalDocs <= 1) return { ok: false, error: 'Không thể khóa hoặc hạ quyền admin cuối cùng.' }
  }
  const data = {
    name,
    email,
    role: input.role,
    permissions: input.role === 'admin' ? null : input.permissions,
    active: input.active,
    skills: input.skills,
    maxQueue: Math.max(1, Math.min(100, input.maxQueue)),
  }
  if (existing) {
    const updated = await payload.update({ collection: 'users', id: existing.id, data, depth: 0, user: actor as never, overrideAccess: false })
    return { ok: true, staff: normalize(updated as never) }
  }
  if (!input.temporaryPassword || input.temporaryPassword.length < 12) return { ok: false, error: 'Tài khoản mới cần mật khẩu tạm ít nhất 12 ký tự.' }
  const created = await payload.create({
    collection: 'users',
    data: { ...data, password: input.temporaryPassword },
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  return { ok: true, staff: normalize(created as never) }
}

export async function adjustManagedCredit(
  customerID: string,
  amount: number,
  text: string,
): Promise<{ ok: true; transactionID: string } | { ok: false; error: string }> {
  const actor = await permittedStaff('customers.credit')
  if (!actor) return { ok: false, error: 'Bạn không có quyền điều chỉnh credit.' }
  const normalizedAmount = Math.round(amount)
  const normalizedText = text.trim()
  if (!customerID || !normalizedAmount || Math.abs(normalizedAmount) > 100_000_000 || normalizedText.length < 3 || normalizedText.length > 300) {
    return { ok: false, error: 'Thông tin điều chỉnh credit không hợp lệ.' }
  }
  const payload = await getPayloadClient()
  const customer = await payload.findByID({ collection: 'users', id: customerID, depth: 0, user: actor as never, overrideAccess: false })
  if (customer.role !== 'customer') return { ok: false, error: 'Tài khoản khách hàng không hợp lệ.' }
  if (normalizedAmount < 0) {
    const ledger = await payload.find({
      collection: 'credit-transactions',
      where: { customer: { equals: customer.id } },
      limit: 500,
      depth: 0,
      user: actor as never,
      overrideAccess: false,
    })
    const balance = ledger.docs.reduce((sum, entry) => sum + entry.amount, 0)
    if (balance + normalizedAmount < 0) return { ok: false, error: 'Không thể trừ quá số dư credit hiện tại.' }
  }
  const transaction = await payload.create({
    collection: 'credit-transactions',
    data: { customer: customer.id, amount: normalizedAmount, text: normalizedText },
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  return { ok: true, transactionID: String(transaction.id) }
}

type ManagedOrderAction =
  | { type: 'approve' }
  | { type: 'reject'; note: string }
  | { type: 'hold' }
  | { type: 'resume' }
  | { type: 'grant-revision' }
  | { type: 'extend'; days: number }

export async function updateManagedOrder(
  code: string,
  action: ManagedOrderAction,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const permission: StaffPermission = action.type === 'approve' || action.type === 'reject'
    ? 'approvals.manage'
    : action.type === 'grant-revision'
      ? 'work.cancel'
      : 'work.manage'
  const actor = await permittedStaff(permission)
  if (!actor) return { ok: false, error: 'Bạn không có quyền thực hiện thao tác này.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'orders',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  const order = result.docs[0]
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' }
  const prevEvents = Array.isArray(order.events) ? order.events : []
  const addEvent = (text: string, extra?: Record<string, unknown>) => [
    ...prevEvents,
    { id: crypto.randomUUID(), t: Date.now(), actor: 'owner', text, ...extra },
  ]
  let data: Partial<typeof order>
  switch (action.type) {
    case 'approve':
    case 'reject': {
      try {
        const { openReviewRound, decideReviewRound } = await import('./reviewRounds')
        const round = await openReviewRound({ code, version: order.version, stage: 'internal_qc' })
        await decideReviewRound({ code, roundId: round.id, decision: action.type === 'approve' ? 'approved' : 'changes_requested', note: action.type === 'reject' ? action.note : '' })
        if (action.type === 'approve') await openReviewRound({ code, version: order.version, stage: 'client' })
        return { ok: true }
      } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không lưu được quyết định.' } }
    }
    case 'hold':
      if (['completed', 'canceled', 'on_hold'].includes(order.jobState)) return { ok: false, error: 'Không thể tạm dừng đơn ở trạng thái này.' }
      data = { jobState: 'on_hold', events: addEvent('Tạm dừng việc', { internal: true }) }
      break
    case 'resume':
      if (order.jobState !== 'on_hold') return { ok: false, error: 'Đơn không ở trạng thái tạm dừng.' }
      data = { jobState: 'queued', events: addEvent('Tiếp tục thực hiện đơn hàng', { internal: true }) }
      break
    case 'grant-revision':
      if (order.status === 'completed' || order.status === 'canceled') return { ok: false, error: 'Đơn đã kết thúc.' }
      data = { extraRevisions: order.extraRevisions + 1, events: addEvent('Chuyên viên tặng thêm 1 lượt sửa') }
      break
    case 'extend': {
      const days = Math.round(action.days)
      if (days < 1 || days > 30 || order.status === 'completed' || order.status === 'canceled') return { ok: false, error: 'Số ngày gia hạn không hợp lệ.' }
      data = {
        dueAt: new Date(new Date(order.dueAt).getTime() + days * 86_400_000).toISOString(),
        events: addEvent(`Gia hạn giao thêm ${days} ngày`),
      }
      break
    }
  }
  await payload.update({
    collection: 'orders',
    id: order.id,
    data,
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  return { ok: true }
}

type ManagedServiceInput = {
  code: string
  basePrice: number
  rushSurcharge: number
  includedRevisions: number
  active: boolean
  options: { code: string; label: string; price: number }[]
}

export async function updateManagedService(
  input: ManagedServiceInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await permittedStaff('services.manage')
  if (!actor) return { ok: false, error: 'Bạn không có quyền quản lý bảng giá.' }
  if (
    !input.code ||
    !Number.isInteger(input.basePrice) ||
    input.basePrice < 100_000 ||
    !Number.isInteger(input.rushSurcharge) ||
    input.rushSurcharge < 0 ||
    !Number.isInteger(input.includedRevisions) ||
    input.includedRevisions < 0 ||
    input.includedRevisions > 10 ||
    input.options.length > 30
  ) return { ok: false, error: 'Bảng giá không hợp lệ.' }
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: 'services',
    where: { code: { equals: input.code } },
    limit: 1,
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  const service = result.docs[0]
  if (!service) return { ok: false, error: 'Không tìm thấy dịch vụ.' }
  if (smePackage(service.code) && (input.rushSurcharge !== 0 || input.options.length)) return { ok: false, error: 'Gói trọn gói không có phụ phí giao gấp hoặc tùy chọn thêm.' }
  const parsedOptions = serviceOptionsInput.safeParse(input.options)
  if (!parsedOptions.success) return { ok: false, error: 'Tùy chọn chưa hợp lệ hoặc có mã bị trùng.' }
  const options = input.options.map((option) => ({
    code: option.code,
    label: option.label.trim().slice(0, 160),
    price: Math.max(0, Math.round(option.price)),
  }))
  if (options.some((option) => !option.label)) return { ok: false, error: 'Tên tùy chọn không được để trống.' }
  await payload.update({
    collection: 'services',
    id: service.id,
    data: {
      basePrice: input.basePrice,
      rushSurcharge: input.rushSurcharge,
      includedRevisions: input.includedRevisions,
      active: input.active,
      options,
    },
    depth: 0,
    user: actor as never,
    overrideAccess: false,
  })
  return { ok: true }
}

export async function createManagedService(input: unknown): Promise<{ ok: true; service: import('@/workos/lib/services').ManagedService } | { ok: false; error: string }> {
  const actor = await permittedStaff('services.manage')
  if (!actor) return { ok: false, error: 'Bạn không có quyền quản lý dịch vụ.' }
  const parsed = createServiceInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Thông tin dịch vụ chưa hợp lệ.' }
  const payload = await getPayloadClient()
  const found = await payload.find({ collection: 'services', where: { code: { equals: parsed.data.code } }, limit: 1, depth: 0, user: actor, overrideAccess: false })
  if (found.docs.length) return { ok: false, error: 'Mã dịch vụ đã tồn tại; hãy dùng mã khác.' }
  try {
    const service = await payload.create({ collection: 'services', data: parsed.data, user: actor, overrideAccess: false, depth: 0 })
    return { ok: true, service }
  } catch { return { ok: false, error: 'Không tạo được dịch vụ. Kiểm tra mã dịch vụ và thử lại.' } }
}

type ManagedSettingsInput = Partial<AiBudgetSettings> & {
  taxId?: string
  supportContact?: string
  notificationDefaults?: { draft: boolean; payment: boolean; marketing: boolean }
  depositPct: number
  smallOrder: number
  extraRevision: number
  qrTtlMin: number
  quoteTtlH: number
  modelBudgetPct: number
  gateway: 'payOS' | 'SePay'
  bankName: string
  bankAccount: string
  accountName: string
  businessName: string
  hours: string
  aiEnabled: boolean
}

export async function updateManagedSettings(
  input: ManagedSettingsInput,
): Promise<{ ok: true; settings: ManagedSettingsInput } | { ok: false; error: string }> {
  const actor = await permittedStaff('settings.manage')
  if (!actor) return { ok: false, error: 'Bạn không có quyền cập nhật cài đặt.' }
  const text = (value: string, max: number) => value.trim().slice(0, max)
  const budgetInput = aiBudgetSchema.partial().safeParse(input)
  if (!budgetInput.success) return { ok: false, error: budgetInput.error.issues[0].message }
  const settings: ManagedSettingsInput = {
    ...budgetInput.data,
    ...(input.taxId !== undefined ? { taxId: text(input.taxId, 20) } : {}),
    ...(input.supportContact !== undefined ? { supportContact: text(input.supportContact, 240) } : {}),
    ...(input.notificationDefaults ? { notificationDefaults: { draft: Boolean(input.notificationDefaults.draft), payment: Boolean(input.notificationDefaults.payment), marketing: Boolean(input.notificationDefaults.marketing) } } : {}),
    depositPct: Math.round(input.depositPct),
    smallOrder: Math.round(input.smallOrder),
    extraRevision: Math.round(input.extraRevision),
    qrTtlMin: Math.round(input.qrTtlMin),
    quoteTtlH: Math.round(input.quoteTtlH),
    modelBudgetPct: Math.round(input.modelBudgetPct),
    gateway: input.gateway,
    bankName: text(input.bankName, 160),
    bankAccount: text(input.bankAccount, 80),
    accountName: text(input.accountName, 160),
    businessName: text(input.businessName, 160),
    hours: text(input.hours, 160),
    aiEnabled: Boolean(input.aiEnabled),
  }
  if (
    settings.depositPct < 20 || settings.depositPct > 100 ||
    settings.smallOrder < 0 || settings.smallOrder > 10_000_000 ||
    settings.extraRevision < 0 || settings.extraRevision > 5_000_000 ||
    settings.qrTtlMin < 5 || settings.qrTtlMin > 60 ||
    settings.quoteTtlH < 1 || settings.quoteTtlH > 168 ||
    settings.modelBudgetPct < 5 || settings.modelBudgetPct > 30 ||
    !['payOS', 'SePay'].includes(settings.gateway) ||
    !settings.bankName || !settings.bankAccount || !settings.accountName || !settings.businessName || !settings.hours
  ) return { ok: false, error: 'Cài đặt chưa hợp lệ.' }
  const current = await readStudioSettingsRaw()
  const sections: SettingsSection[] = ['doanh-nghiep', 'bao-gia', 'thanh-toan', 'hoa-don', 'ai-chi-phi', 'thong-bao']
  const changes = sections.flatMap(section => {
    const before = sectionValues(section, current)
    const change = settingsChange(section, current, sectionValues(section, { ...current, ...settings }), before, actor.id)
    if (!change) return []
    const patch = Object.fromEntries(Object.keys(before).filter(key => Object.hasOwn(settings, key)).map(key => [key, change.after[key]]))
    return [sectionMutation(current, change, patch)]
  })
  const saved = changes.length ? await writeStudioSettings(changes) : current
  const updated = Object.assign({}, ...sections.map(section => sectionValues(section, saved)))
  return {
    ok: true,
    settings: {
      ...aiBudgetSchema.parse(updated),
      taxId: updated.taxId ?? '',
      supportContact: updated.supportContact ?? '',
      notificationDefaults: updated.notificationDefaults ?? { draft: true, payment: true, marketing: false },
      depositPct: updated.depositPct,
      smallOrder: updated.smallOrder,
      extraRevision: updated.extraRevision,
      qrTtlMin: updated.qrTtlMin,
      quoteTtlH: updated.quoteTtlH,
      modelBudgetPct: updated.modelBudgetPct,
      gateway: updated.gateway,
      bankName: updated.bankName,
      bankAccount: updated.bankAccount,
      accountName: updated.accountName,
      businessName: updated.businessName,
      hours: updated.hours,
      aiEnabled: updated.aiEnabled,
    },
  }
}

export async function updateManagedCustomer(
  customerID: string,
  input: { tags?: string[]; note?: string }
): Promise<{ ok: true; customer: { id: string; tags: string[]; note: string } } | { ok: false; error: string }> {
  const actor = await appAuth.currentUser() as unknown as StaffIdentity | null
  if (!actor || actor.role === 'customer' || (!hasStaffPermission(actor, 'team.manage') && !hasStaffPermission(actor, 'customers.read') && !hasStaffPermission(actor, 'customers.credit'))) {
    return { ok: false, error: 'Bạn không có quyền cập nhật thông tin khách hàng.' }
  }
  const payload = await getPayloadClient()
  const found = await payload.findByID({ collection: 'users', id: customerID, depth: 0, overrideAccess: true })
  if (!found || found.role !== 'customer') {
    return { ok: false, error: 'Không tìm thấy khách hàng.' }
  }
  const tags = Array.isArray(input.tags) ? input.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 20) : found.tags ?? []
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 2000) : found.note ?? ''
  await payload.update({
    collection: 'users',
    id: customerID,
    data: { tags, note },
    depth: 0,
    overrideAccess: true,
  })
  return { ok: true, customer: { id: customerID, tags, note } }
}

export async function initializeSmePackages(): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await permittedStaff('services.manage')
  if (!actor) return { ok: false, error: 'Bạn không có quyền quản lý gói dịch vụ.' }
  const payload = await getPayloadClient()
  for (const pack of SME_PACKAGES) {
    const found = await payload.find({ collection: 'services', where: { code: { equals: pack.code } }, limit: 1, depth: 0, user: actor, overrideAccess: false })
    if (found.docs.length) continue
    await payload.create({ collection: 'services', data: {
      code: pack.code, name: pack.name, shortName: pack.name, description: pack.description,
      basePrice: pack.basePrice, includedRevisions: pack.includedRevisions, slaDays: pack.slaDays,
      rushSurcharge: 0, active: true, options: [], deliverables: pack.deliverables.map(label => ({ label })),
      briefForm: packageBriefForm(pack.code),
    }, user: actor, overrideAccess: false })
  }
  return { ok: true }
}
