import { planGuestReview } from './collections/guest-review-transaction'
import { planSettingsCas } from './collections/settings-cas'
import { creditOrderStage } from './collections/pipeline-policy'
import { planReviewTransaction, type ReviewCommand, type ReviewDocument } from './collections/review-transaction'
import type { ReviewRound } from './collections/review-round-policy'
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function isLocalBackendMode(): boolean {
  return !process.env.VITEST && !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
}

type DocRow = {
  collection: string
  id: string
  data: Record<string, unknown>
  created_at: string
  updated_at: string
}

type GlobalRow = {
  slug: string
  data: Record<string, unknown>
  updated_at: string
}

type LocalAuthUser = {
  id: string
  email: string
  passwordSalt: string
  passwordHash: string
  user_metadata: Record<string, unknown>
  created_at: string
}

type LocalStoreData = {
  docs: DocRow[]
  globals: GlobalRow[]
  authUsers: LocalAuthUser[]
  secret: string
}

const DATA_DIR = resolve(process.cwd(), '.data')
const DB_FILE = join(DATA_DIR, 'workos-db.json')
const MEDIA_DIR = join(DATA_DIR, 'media')

const INITIAL_SEED_DOCS: Array<{ collection: string; id: string; data: Record<string, unknown> }> = [
  {
    collection: 'services',
    id: 'svc-logo',
    data: {
      code: 'logo',
      name: 'Logo tối giản',
      shortName: 'Logo & nhận diện',
      description: 'Logo vector, bản đen trắng và biểu tượng, dùng được từ biển hiệu đến avatar.',
      basePrice: 990000,
      rushSurcharge: 300000,
      includedRevisions: 3,
      slaDays: 3,
      active: true,
      deliverables: [{ label: 'Logo chính (SVG, PNG)' }, { label: 'Bản đen trắng' }, { label: 'Biểu tượng 1:1' }],
      options: [{ code: 'mini', label: 'Bộ nhận diện mini (danh thiếp, ly)', price: 300000 }],
      createdAt: '2026-11-11T12:39:29.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'services',
    id: 'svc-post',
    data: {
      code: 'post',
      name: 'Bộ 6 post mạng xã hội',
      shortName: 'Thiết kế post',
      description: 'Bộ post Facebook/Instagram đồng bộ nhận diện, kèm caption gợi ý.',
      basePrice: 690000,
      rushSurcharge: 200000,
      includedRevisions: 2,
      slaDays: 2,
      active: true,
      deliverables: [{ label: '6 post 1:1 (PNG)' }, { label: 'File Canva chỉnh sửa được' }, { label: 'Caption gợi ý' }],
      options: [{ code: 'more3', label: 'Thêm 3 post', price: 290000 }],
      createdAt: '2026-11-11T12:39:30.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'services',
    id: 'svc-video',
    data: {
      code: 'video',
      name: 'Video AI 15 giây',
      shortName: 'Video AI',
      description: 'Video dọc 9:16 cho TikTok/Reels, dựng bằng AI từ ảnh và ý tưởng của bạn.',
      basePrice: 990000,
      rushSurcharge: 300000,
      includedRevisions: 2,
      slaDays: 3,
      active: true,
      deliverables: [{ label: 'Video MP4 9:16' }, { label: 'Bản không chữ' }, { label: 'Ảnh bìa' }],
      options: [
        { code: 'sub', label: 'Phụ đề tiếng Việt', price: 150000 },
        { code: 'music', label: 'Nhạc nền bản quyền', price: 150000 },
      ],
      createdAt: '2026-11-11T12:39:31.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'services',
    id: 'svc-landing',
    data: {
      code: 'landing',
      name: 'Landing page',
      shortName: 'Landing page',
      description: 'Trang đích một trang trên WordPress/Flatsome, tối ưu điện thoại.',
      basePrice: 2900000,
      rushSurcharge: 800000,
      includedRevisions: 2,
      slaDays: 5,
      active: true,
      deliverables: [
        { label: 'Trang hoàn chỉnh trên tên miền của bạn' },
        { label: 'Tài khoản quản trị' },
        { label: 'Hướng dẫn chỉnh nội dung' },
      ],
      options: [
        { code: 'form', label: 'Form đặt bàn / đặt hàng', price: 400000 },
        { code: 'host', label: 'Tên miền + hosting 1 năm', price: 900000 },
      ],
      createdAt: '2026-11-11T12:39:32.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'plans',
    id: 'plan-co-ban',
    data: {
      code: 'co-ban',
      name: 'Cơ bản',
      price: 1490000,
      creditAmount: 1600000,
      parallelJobs: 1,
      active: true,
      perks: [{ label: '1 việc chạy cùng lúc' }, { label: 'Credit dùng trong 30 ngày' }, { label: 'Hỗ trợ trong giờ làm việc' }],
      createdAt: '2026-11-11T12:39:29.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'plans',
    id: 'plan-tang-truong',
    data: {
      code: 'tang-truong',
      name: 'Tăng trưởng',
      price: 2990000,
      creditAmount: 3400000,
      parallelJobs: 2,
      active: true,
      perks: [{ label: '2 việc chạy cùng lúc' }, { label: 'Ưu tiên xếp hàng' }, { label: 'Thêm 1 lượt sửa mỗi đơn' }],
      createdAt: '2026-11-11T12:39:29.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
  {
    collection: 'plans',
    id: 'plan-doanh-nghiep',
    data: {
      code: 'doanh-nghiep',
      name: 'Doanh nghiệp',
      price: 5990000,
      creditAmount: 7000000,
      parallelJobs: 4,
      active: true,
      perks: [{ label: '4 việc chạy cùng lúc' }, { label: 'Bộ nhận diện lưu sẵn' }, { label: 'Chuyên viên riêng' }],
      createdAt: '2026-11-11T12:39:29.350Z',
      updatedAt: '2026-11-11T12:39:29.350Z',
    },
  },
]

let cachedStore: LocalStoreData | null = null
let cachedMtime = 0

function loadStore(): LocalStoreData {
  mkdirSync(DATA_DIR, { recursive: true })
  if (existsSync(DB_FILE)) {
    try {
      const mtime = statSync(DB_FILE).mtimeMs
      if (cachedStore && mtime === cachedMtime) return cachedStore
      cachedStore = JSON.parse(readFileSync(DB_FILE, 'utf8')) as LocalStoreData
      cachedStore.docs ??= []
      cachedStore.globals ??= []
      cachedStore.authUsers ??= []
      cachedStore.secret ||= randomBytes(32).toString('hex')
      cachedMtime = mtime
      return cachedStore
    } catch {
      // Corrupted file fallback below
    }
  } else if (cachedStore) {
    return cachedStore
  }
  const now = new Date().toISOString()
  cachedStore = {
    docs: INITIAL_SEED_DOCS.map((item) => ({
      collection: item.collection,
      id: item.id,
      data: structuredClone(item.data),
      created_at: now,
      updated_at: now,
    })),
    globals: [],
    authUsers: [],
    secret: randomBytes(32).toString('hex'),
  }
  persistStore()
  return cachedStore
}

function persistStore() {
  if (!cachedStore) return
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(DB_FILE, JSON.stringify(cachedStore, null, 2), 'utf8')
  try {
    cachedMtime = statSync(DB_FILE).mtimeMs
  } catch {
    // ignore
  }
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex')
}

function signTokenPayload(payloadObj: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payloadObj)).toString('base64url')
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url')
  return `local.${encoded}.${sig}`
}

function verifyTokenPayload(token: string, secret: string): Record<string, unknown> | null {
  if (!token.startsWith('local.')) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [, encoded, sig] = parts
  const expected = createHmac('sha256', secret).update(encoded).digest('base64url')
  const bufA = Buffer.from(sig)
  const bufB = Buffer.from(expected)
  if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) return null
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Record<string, unknown>
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

export function localSignUpWithPassword(input: {
  email: string
  password: string
  metadata?: Record<string, unknown>
}): { ok: true; token: string; user: { id: string; email: string; user_metadata: Record<string, unknown> } } | { ok: false; error: string } {
  const store = loadStore()
  const email = input.email.trim().toLowerCase()
  if (store.authUsers.some((u) => u.email === email)) {
    return { ok: false, error: 'Email này đã có tài khoản.' }
  }
  const salt = randomBytes(16).toString('hex')
  const user: LocalAuthUser = {
    id: randomUUID(),
    email,
    passwordSalt: salt,
    passwordHash: hashPassword(input.password, salt),
    user_metadata: input.metadata ?? {},
    created_at: new Date().toISOString(),
  }
  store.authUsers.push(user)
  persistStore()
  const token = signTokenPayload({ sub: user.id, exp: Date.now() + 7 * 24 * 3600_000 }, store.secret)
  return { ok: true, token, user: { id: user.id, email: user.email, user_metadata: user.user_metadata } }
}

export function localSignInWithPassword(input: {
  email: string
  password: string
}): { ok: true; token: string; user: { id: string; email: string; user_metadata: Record<string, unknown> } } | { ok: false; error: string } {
  const store = loadStore()
  const email = input.email.trim().toLowerCase()
  const user = store.authUsers.find((u) => u.email === email)
  if (!user) return { ok: false, error: 'Email hoặc mật khẩu không đúng.' }
  const actual = Buffer.from(hashPassword(input.password, user.passwordSalt), 'hex')
  const expected = Buffer.from(user.passwordHash, 'hex')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { ok: false, error: 'Email hoặc mật khẩu không đúng.' }
  }
  const token = signTokenPayload({ sub: user.id, exp: Date.now() + 7 * 24 * 3600_000 }, store.secret)
  return { ok: true, token, user: { id: user.id, email: user.email, user_metadata: user.user_metadata } }
}

function stableJson(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val)
  if (Array.isArray(val)) return `[${val.map(stableJson).join(',')}]`
  const obj = val as Record<string, unknown>
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(',')}}`
}

function stripId(obj: unknown): Record<string, unknown> {
  const clone = structuredClone((obj ?? {}) as Record<string, unknown>)
  delete clone.id
  return clone
}

class LocalQueryBuilder {
  private table: 'app_docs' | 'app_globals'
  private filters: Array<(row: Record<string, unknown>) => boolean> = []
  private rangeBounds: [number, number] | null = null
  private headCount = false
  private op: 'select' | 'insert' | 'upsert' | 'delete' = 'select'
  private writePayload: unknown = null

  constructor(table: 'app_docs' | 'app_globals') {
    this.table = table
  }

  select(_cols?: string, opts?: { count?: 'exact'; head?: boolean }) {
    this.op = 'select'
    if (opts?.head && opts?.count === 'exact') this.headCount = true
    return this
  }

  eq(col: string, val: unknown) {
    // Mirrors PostgREST's `data->>field` text projection for JSON document filters.
    const jsonKey = col.startsWith('data->>') ? col.slice(7) : null
    this.filters.push((row) => {
      if (!jsonKey) return String(row[col] ?? '') === String(val ?? '')
      const value = (row.data as Record<string, unknown> | undefined)?.[jsonKey]
      return value != null && (typeof value === 'object' ? JSON.stringify(value) : String(value)) === String(val ?? '')
    })
    return this
  }

  range(from: number, to: number) {
    this.rangeBounds = [from, to]
    return this
  }

  insert(payload: unknown) {
    this.op = 'insert'
    this.writePayload = payload
    return this
  }

  upsert(payload: unknown) {
    this.op = 'upsert'
    this.writePayload = payload
    return this
  }

  delete() {
    this.op = 'delete'
    return this
  }

  async maybeSingle() {
    const res = await this.execute()
    return { data: Array.isArray(res.data) ? (res.data[0] ?? null) : res.data, error: res.error }
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }

  private async execute(): Promise<{ data: any; error: any; count?: number }> {
    const store = loadStore()
    const now = new Date().toISOString()

    if (this.table === 'app_docs') {
      if (this.op === 'insert' || this.op === 'upsert') {
        const items = Array.isArray(this.writePayload) ? this.writePayload : [this.writePayload]
        for (const raw of items as Array<Record<string, unknown>>) {
          const collection = String(raw.collection)
          const id = String(raw.id)
          const data = structuredClone((raw.data ?? {}) as Record<string, unknown>)
          const idx = store.docs.findIndex((r) => r.collection === collection && r.id === id)
          if (idx >= 0) {
            if (this.op === 'insert') return { data: null, error: { message: 'Duplicate primary key' } }
            store.docs[idx] = { ...store.docs[idx], data, updated_at: String(raw.updated_at ?? now) }
          } else {
            store.docs.push({ collection, id, data, created_at: now, updated_at: String(raw.updated_at ?? now) })
          }
        }
        persistStore()
        return { data: null, error: null }
      }

      if (this.op === 'delete') {
        store.docs = store.docs.filter((r) => !this.filters.every((fn) => fn(r as unknown as Record<string, unknown>)))
        persistStore()
        return { data: null, error: null }
      }

      const matched = store.docs.filter((r) => this.filters.every((fn) => fn(r as unknown as Record<string, unknown>)))
      if (this.headCount) return { data: null, error: null, count: matched.length }
      const sliced = this.rangeBounds ? matched.slice(this.rangeBounds[0], this.rangeBounds[1] + 1) : matched
      return { data: sliced.map((r) => ({ id: r.id, collection: r.collection, data: structuredClone(r.data) })), error: null }
    }

    // app_globals
    if (this.op === 'upsert' || this.op === 'insert') {
      const raw = this.writePayload as Record<string, unknown>
      const slug = String(raw.slug)
      const data = structuredClone((raw.data ?? {}) as Record<string, unknown>)
      const idx = store.globals.findIndex((g) => g.slug === slug)
      if (idx >= 0) store.globals[idx] = { slug, data, updated_at: String(raw.updated_at ?? now) }
      else store.globals.push({ slug, data, updated_at: String(raw.updated_at ?? now) })
      persistStore()
      return { data: null, error: null }
    }

    const matched = store.globals.filter((g) => this.filters.every((fn) => fn(g as unknown as Record<string, unknown>)))
    return { data: matched.map((g) => ({ slug: g.slug, data: structuredClone(g.data) })), error: null }
  }
}

const COMPARE_WHITELIST = new Set([
  'partner-offers',
  'agent-configs',
  'runtime-configs',
  'agent-runs',
  'sales-workspaces',
  'work-requests',
  'agent-tool-grants',
  'agent-skills',
  'mcp-connections',
  'tool-calls',
  'sales-invoices',
  'review-rounds',
])

function publishLocalTransaction(store: LocalStoreData, changes: Partial<Pick<LocalStoreData, 'docs' | 'globals'>>) {
  mkdirSync(DATA_DIR, { recursive: true })
  const temporary = `${DB_FILE}.${randomUUID()}.tmp`
  writeFileSync(temporary, JSON.stringify({ ...store, ...changes }, null, 2), 'utf8')
  renameSync(temporary, DB_FILE)
  Object.assign(store, changes)
  cachedMtime = statSync(DB_FILE).mtimeMs
}

async function executeLocalRpc(fn: string, args: Record<string, any>): Promise<{ data: any; error: any }> {
  const store = loadStore()
  const stamp = new Date().toISOString()
  let workingDocs = store.docs
  const getDoc = (col: string, id: string) => store.docs.find((r) => r.collection === col && r.id === id)
  const putDoc = (col: string, id: string, data: Record<string, unknown>) => {
    const idx = workingDocs.findIndex((r) => r.collection === col && r.id === id)
    if (idx >= 0) workingDocs[idx] = { ...workingDocs[idx], data: stripId(data), updated_at: stamp }
    else workingDocs.push({ collection: col, id, data: stripId(data), created_at: stamp, updated_at: stamp })
  }
  const creditBalance = (customer: string) =>
    store.docs
      .filter((r) => r.collection === 'credit-transactions' && String(r.data.customer) === customer)
      .reduce((sum, r) => sum + Number(r.data.amount ?? 0), 0)

  try {
    if (fn === 'workos_settings_cas') {
      const current = store.globals.find(row => row.slug === 'studio-settings')?.data ?? {}
      const next = planSettingsCas(current, args.p_changes, (left, right) => stableJson(left) === stableJson(right))
      if (next !== current) {
        const globals = [...store.globals.filter(row => row.slug !== 'studio-settings'), { slug: 'studio-settings', data: next, updated_at: stamp }]
        publishLocalTransaction(store, { globals })
      }
      return { data: next, error: null }
    }
    if (['workos_open_review_round', 'workos_decide_review_round', 'workos_decide_guest_review', 'workos_set_review_due', 'workos_accept_review_changes'].includes(fn)) {
      const roundRow = getDoc('review-rounds', String(args.p_round))
      const orderId = fn === 'workos_open_review_round' ? String(args.p_order) : String(roundRow?.data.order)
      const orderRow = getDoc('orders', orderId)
      if (!orderRow) throw new Error('Không tìm thấy đơn hàng.')
      const round = roundRow ? { ...roundRow.data, id: roundRow.id } as ReviewRound : undefined
      const rounds = store.docs.filter(r => r.collection === 'review-rounds' && r.data.order === orderId).map(r => ({ ...r.data, id: r.id }) as ReviewRound)
      if (fn === 'workos_open_review_round' && args.p_submit && !getDoc('review-rounds', `review-${orderId}-${args.p_version}-${args.p_stage}`) && !store.docs.some(r => r.collection === 'order-assets' && r.data.order === orderId && r.data.kind === 'preview' && r.data.version === args.p_version)) throw new Error('Tải bản nháp lên trước khi gửi duyệt.')
      if (['workos_decide_review_round', 'workos_decide_guest_review'].includes(fn) && round?.status === 'pending' && stableJson(roundRow!.data) !== stableJson(stripId(args.p_expected))) throw new Error('Dữ liệu vừa thay đổi. Tải lại trước khi tiếp tục.')
      const command: ReviewCommand = fn === 'workos_open_review_round'
        ? { operation: 'open', actor: String(args.p_actor), version: Number(args.p_version), stage: args.p_stage, submit: Boolean(args.p_submit) }
        : fn === 'workos_decide_review_round'
          ? { operation: 'decide', actor: String(args.p_actor), expected: args.p_expected as ReviewDocument, decision: args.p_decision, note: args.p_note, acceptance: args.p_acceptance, qrTtlMin: Number(store.globals.find(g => g.slug === 'studio-settings')?.data.qrTtlMin ?? 30) }
          : fn === 'workos_accept_review_changes' ? { operation: 'minor', actor: String(args.p_actor) } : { operation: 'due', actor: String(args.p_actor), dueAt: args.p_due }
      const order = { ...orderRow.data, id: orderId }
      const guest = fn === 'workos_decide_guest_review'
      const result = guest
        ? planGuestReview(order, round, { claims: args.p_claims, name: args.p_name, decision: args.p_decision, note: args.p_note, annotations: args.p_annotations,
          expected: args.p_expected, qrTtlMin: Number(store.globals.find(g => g.slug === 'studio-settings')?.data.qrTtlMin ?? 30) }, stamp, id => {
          const row = getDoc('order-assets', id)
          return row ? { ...row.data, id } as unknown as NonNullable<ReturnType<Parameters<typeof planGuestReview>[4]>> : undefined
        })
        : planReviewTransaction(order, rounds, round, command, stamp)
      if (result.writes.length) {
        // Stage without mutating the live cache; atomic rename publishes the complete transaction.
        const nextDocs = store.docs.slice()
        for (const write of result.writes) {
          if (write.collection === 'orders' && write.data.status === 'completed' && !write.data.deliveredAt && store.docs.some(r => r.collection === 'order-assets' && r.data.order === orderId && r.data.kind === 'original')) write.data.deliveredAt = stamp
          const idx = nextDocs.findIndex(r => r.collection === write.collection && r.id === write.id)
          if (guest && write.collection === 'review-comments' && idx >= 0) throw new Error('Góp ý đã tồn tại.')
          const previous = idx < 0 ? undefined : nextDocs[idx]
          const next = { collection: write.collection, id: write.id, data: stripId(write.data), created_at: previous?.created_at ?? stamp, updated_at: stamp }
          if (idx < 0) nextDocs.push(next)
          else nextDocs[idx] = next
        }
        if (guest && Number(args.p_claims.expires) <= Date.now()) throw new Error('Link duyệt đã hết hạn.')
        publishLocalTransaction(store, { docs: nextDocs })
      }
      return { data: result.round, error: null }
    }

    if (fn === 'workos_compare_document') {
      const col = String(args.p_collection)
      if (!COMPARE_WHITELIST.has(col)) throw new Error('Unsupported collection')
      const row = getDoc(col, String(args.p_id))
      if (!row || stableJson(row.data) !== stableJson(stripId(args.p_expected))) return { data: false, error: null }
      putDoc(col, String(args.p_id), args.p_next)
      persistStore()
      return { data: true, error: null }
    }

    if (fn === 'workos_pay_final_credit') {
      const customer = String(args.p_customer)
      const orderId = String(args.p_order)
      const orderRow = getDoc('orders', orderId)
      if (!orderRow || String(orderRow.data.customer) !== customer) throw new Error('Không tìm thấy đơn hàng.')
      const paymentId = `credit-final-${orderId}`
      if (store.docs.some((r) => r.collection === 'credit-transactions' && String(r.data.payment) === paymentId)) {
        return { data: { ok: true, paymentId }, error: null }
      }
      if (orderRow.data.status !== 'awaiting_final') throw new Error('Đơn chưa đến bước thanh toán phần còn lại.')
      const amountDue = Math.max(0, Number(orderRow.data.total ?? 0) - Number(orderRow.data.paid ?? 0))
      if (amountDue <= 0 || creditBalance(customer) < amountDue) {
        throw new Error('Số dư credit không đủ hoặc đơn đã thanh toán đủ.')
      }
      workingDocs = store.docs.slice()
      putDoc('payments', paymentId, {
        reference: `CREDIT-${orderId}`,
        customer,
        order: orderId,
        kind: 'final',
        method: 'credit',
        amount: amountDue,
        status: 'paid',
        paidAt: stamp,
        expiresAt: stamp,
        createdAt: stamp,
        updatedAt: stamp,
      })
      workingDocs = workingDocs.map(row => row.collection === 'payments' && String(row.data.order) === orderId && row.data.kind === 'final' && row.data.status === 'pending'
        ? { ...row, updated_at: stamp, data: { ...row.data, status: 'expired', updatedAt: stamp } } : row)
      putDoc('credit-transactions', paymentId, {
        customer,
        order: orderId,
        payment: paymentId,
        amount: -amountDue,
        text: `Thanh toán phần còn lại ${String(orderRow.data.code ?? orderId)}`,
        createdAt: stamp,
        updatedAt: stamp,
      })
      putDoc('orders', orderId, creditOrderStage(orderRow.data, {
        paid: Number(orderRow.data.total ?? 0),
        status: 'completed',
        jobState: 'completed',
        updatedAt: stamp,
      }, stamp))
      publishLocalTransaction(store, { docs: workingDocs })
      return { data: { ok: true, paymentId }, error: null }
    }

    if (fn === 'workos_pay_deposit_credit') {
      const customer = String(args.p_customer)
      const orderId = String(args.p_order)
      const orderRow = getDoc('orders', orderId)
      if (!orderRow || String(orderRow.data.customer) !== customer) throw new Error('Không tìm thấy đơn hàng.')
      const txId = `credit-deposit-${orderId}`
      if (getDoc('credit-transactions', txId)) return { data: { ok: true, paymentId: txId }, error: null }
      if (orderRow.data.status !== 'awaiting_deposit') throw new Error('Đơn không còn chờ đặt cọc.')
      const pending = store.docs
        .filter((r) => r.collection === 'payments' && String(r.data.order) === orderId && r.data.kind === 'deposit' && r.data.status === 'pending')
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
      if (!pending) throw new Error('Chưa có yêu cầu đặt cọc; mở lại báo giá.')
      const amountDue = Number(pending.data.amount ?? 0)
      if (amountDue <= 0 || creditBalance(customer) < amountDue) throw new Error('Số dư credit không đủ.')
      workingDocs = store.docs.slice()
      putDoc('payments', pending.id, {
        ...pending.data,
        status: 'paid',
        method: 'credit',
        paidAt: stamp,
        gatewayReference: `CREDIT-${orderId}`,
        updatedAt: stamp,
      })
      putDoc('credit-transactions', txId, {
        customer,
        order: orderId,
        payment: pending.id,
        amount: -amountDue,
        text: `Đặt cọc ${String(orderRow.data.code ?? orderId)}`,
        createdAt: stamp,
        updatedAt: stamp,
      })
      putDoc('orders', orderId, creditOrderStage(orderRow.data, {
        paid: Math.min(Number(orderRow.data.total ?? 0), Number(orderRow.data.paid ?? 0) + amountDue),
        status: 'active',
        updatedAt: stamp,
      }, stamp))
      publishLocalTransaction(store, { docs: workingDocs })
      return { data: { ok: true, paymentId: pending.id }, error: null }
    }

    if (fn === 'workos_spend_resource_credit') {
      const customer = String(args.p_customer)
      const purchase = String(args.p_purchase)
      const amount = Number(args.p_amount ?? 0)
      const txId = `credit-resource-${purchase}`
      if (getDoc('credit-transactions', txId)) return { data: { ok: true, id: txId }, error: null }
      if (!amount || amount <= 0) throw new Error('Số tiền không hợp lệ.')
      if (creditBalance(customer) < amount) throw new Error('Số dư credit không đủ.')
      putDoc('credit-transactions', txId, {
        customer,
        resourcePurchase: purchase,
        payment: String(args.p_payment),
        amount: -amount,
        text: String(args.p_text ?? ''),
        createdAt: stamp,
        updatedAt: stamp,
      })
      persistStore()
      return { data: { ok: true, id: txId }, error: null }
    }

    if (fn === 'workos_claim_public_chat') {
      const shop = String(args.p_shop)
      const day = stamp.slice(0, 10)
      const key = `shop-budget-${shop}-${day}`
      const tick = Date.now()
      const existing = getDoc('ai-access-state', key)
      const countUsed = Number(existing?.data.count ?? 0)
      const lastAt = Number(existing?.data.lastAt ?? 0)
      if (countUsed >= 100 || tick - lastAt < 1500) return { data: false, error: null }
      putDoc('ai-access-state', key, { count: countUsed + 1, lastAt: tick, conversation: String(args.p_conversation) })
      persistStore()
      return { data: true, error: null }
    }

    if (fn === 'workos_admit_agent_run') {
      const run = args.p_run as Record<string, any>
      const agent = getDoc('agent-configs', String(run.agent))
      const runtime = agent ? getDoc('runtime-configs', String(agent.data.runtime)) : undefined
      if (!agent || !runtime || !agent.data.enabled || runtime.data.status !== 'connected') {
        throw new Error('Agent hoặc runtime chưa sẵn sàng.')
      }
      const activeKey = run.remoteKey ? String(run.remoteKey) : null
      if (
        store.docs.some(
          (r) =>
            r.collection === 'agent-runs' &&
            r.data.status === 'running' &&
            (String(r.data.agent) === String(run.agent) || (activeKey && String(r.data.remoteKey) === activeKey)),
        )
      ) {
        throw new Error('Agent đang có lượt chạy.')
      }
      if (args.p_task) {
        const taskRow = getDoc('work-requests', String(args.p_task))
        if (
          !taskRow ||
          stableJson(taskRow.data) !== stableJson(stripId(args.p_expected)) ||
          !['assigned', 'revision', 'failed'].includes(String(taskRow.data.status)) ||
          String(taskRow.data.agent) !== String(run.agent)
        ) {
          throw new Error('Công việc vừa thay đổi. Tải lại trước khi chạy.')
        }
        putDoc('work-requests', String(args.p_task), {
          ...taskRow.data,
          status: 'running',
          run: String(run.id),
          updatedAt: String(run.createdAt ?? stamp),
        })
      }
      putDoc('agent-runs', String(run.id), run)
      persistStore()
      return { data: true, error: null }
    }

    if (fn === 'workos_deliver_work') {
      const id = String(args.p_id)
      const taskRow = getDoc('work-requests', id)
      if (
        !taskRow ||
        stableJson(taskRow.data) !== stableJson(stripId(args.p_expected)) ||
        taskRow.data.status !== 'approved' ||
        !String(taskRow.data.output ?? '').length
      ) {
        return { data: false, error: null }
      }
      putDoc('messages', `work-delivery-${id}`, {
        conversation: taskRow.data.conversation,
        customer: taskRow.data.customer,
        sender: 'owner',
        text: `Bàn giao: ${String(taskRow.data.title ?? '')}\n\n${String(taskRow.data.output ?? '')}`,
        createdAt: stamp,
        updatedAt: stamp,
      })
      putDoc('work-requests', id, {
        ...taskRow.data,
        status: 'delivered',
        deliveredBy: String(args.p_actor),
        deliveredAt: stamp,
        updatedAt: stamp,
      })
      persistStore()
      return { data: true, error: null }
    }

    return { data: null, error: { message: `Unknown RPC ${fn}` } }
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : String(err) } }
  }
}

export function serveLocalMediaRequest(request: Request): Response | null {
  const url = new URL(request.url)
  if (!url.pathname.startsWith('/api/local-media')) return null
  const store = loadStore()
  const token = url.searchParams.get('token') ?? ''
  const payload = verifyTokenPayload(token, store.secret)
  if (!payload || typeof payload.path !== 'string') {
    return new Response('Forbidden', { status: 403 })
  }
  const safeRel = payload.path.replace(/\.\./g, '').replace(/^\/+/, '')
  const filePath = join(MEDIA_DIR, safeRel)
  if (!existsSync(filePath)) return new Response('Not Found', { status: 404 })
  const data = readFileSync(filePath)
  const headers = new Headers({ 'content-type': String(payload.mime || 'application/octet-stream') })
  if (payload.download) {
    headers.set('content-disposition', `attachment; filename="${String(payload.download).replace(/"/g, '')}"`)
  }
  headers.set('accept-ranges', 'bytes')
  // Byte ranges let local video previews seek like the hosted storage does.
  const range = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/)
  if (range && (range[1] || range[2])) {
    const size = data.byteLength
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
    headers.set('content-range', `bytes ${start}-${end}/${size}`)
    return new Response(data.subarray(start, end + 1), { status: 206, headers })
  }
  return new Response(data, { status: 200, headers })
}

const localAdminClient = {
  from(table: 'app_docs' | 'app_globals') {
    return new LocalQueryBuilder(table)
  },
  rpc(fn: string, args: Record<string, any>) {
    return executeLocalRpc(fn, args)
  },
  auth: {
    async getUser(token: string) {
      const store = loadStore()
      const payload = verifyTokenPayload(token, store.secret)
      if (!payload || typeof payload.sub !== 'string') return { data: { user: null }, error: { message: 'Invalid token' } }
      const user = store.authUsers.find((u) => u.id === payload.sub)
      if (!user) return { data: { user: null }, error: { message: 'User not found' } }
      return {
        data: { user: { id: user.id, email: user.email, user_metadata: user.user_metadata } },
        error: null,
      }
    },
    admin: {
      async createUser(input: { email: string; password: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> }) {
        const res = localSignUpWithPassword({
          email: input.email,
          password: input.password,
          metadata: input.user_metadata,
        })
        if (!res.ok) return { data: { user: null }, error: { message: res.error } }
        return { data: { user: res.user }, error: null }
      },
      async updateUserById(id: string, input: { email?: string; password?: string }) {
        const store = loadStore()
        const user = store.authUsers.find((u) => u.id === id)
        if (!user) return { data: { user: null }, error: { message: 'User not found' } }
        if (input.email) {
          const email = input.email.trim().toLowerCase()
          if (store.authUsers.some((u) => u.id !== id && u.email === email)) {
            return { data: { user: null }, error: { message: 'Email đã tồn tại.' } }
          }
          user.email = email
          persistStore()
        }
        if (input.password !== undefined) {
          user.passwordSalt = randomBytes(16).toString('hex')
          user.passwordHash = hashPassword(input.password, user.passwordSalt)
          persistStore()
        }
        return { data: { user: { id: user.id, email: user.email, user_metadata: user.user_metadata } }, error: null }
      },
    },
  },
  storage: {
    from(_bucket: string) {
      return {
        async upload(storagePath: string, data: Uint8Array, opts?: { contentType?: string }) {
          const safeRel = storagePath.replace(/\.\./g, '').replace(/^\/+/, '')
          const fullPath = join(MEDIA_DIR, safeRel)
          mkdirSync(dirname(fullPath), { recursive: true })
          writeFileSync(fullPath, data)
          writeFileSync(`${fullPath}.meta.json`, JSON.stringify({ contentType: opts?.contentType ?? 'application/octet-stream' }), 'utf8')
          return { data: { path: safeRel }, error: null }
        },
        async download(storagePath: string) {
          const safeRel = storagePath.replace(/\.\./g, '').replace(/^\/+/, '')
          const fullPath = join(MEDIA_DIR, safeRel)
          if (!existsSync(fullPath)) return { data: null, error: { message: 'Not found' } }
          return { data: new Blob([readFileSync(fullPath)]), error: null }
        },
        async createSignedUrl(storagePath: string, seconds: number, opts?: { download?: string }) {
          const store = loadStore()
          const safeRel = storagePath.replace(/\.\./g, '').replace(/^\/+/, '')
          let mime = 'application/octet-stream'
          const metaFile = `${join(MEDIA_DIR, safeRel)}.meta.json`
          if (existsSync(metaFile)) {
            try {
              mime = JSON.parse(readFileSync(metaFile, 'utf8')).contentType ?? mime
            } catch {
              // ignore
            }
          }
          const token = signTokenPayload(
            { path: safeRel, mime, download: opts?.download, exp: Date.now() + seconds * 1000 },
            store.secret,
          )
          return { data: { signedUrl: `/api/local-media?token=${encodeURIComponent(token)}` }, error: null }
        },
      }
    },
  },
}

export async function getBackendAdmin(): Promise<any> {
  if (isLocalBackendMode()) return localAdminClient
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
  return supabaseAdmin
}
