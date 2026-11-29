import { authStore } from '../src/workos/lib/app-auth'
import { bootstrapStudioWorkforce } from '../src/workos/server/actions/modules'
import { getBackendAdmin, localSignUpWithPassword } from '../src/workos/server/local-backend.server'

async function ensureLocalAccount(input: {
  email: string
  password: string
  name: string
  role: 'admin' | 'manager' | 'customer'
  businessName?: string
  phone?: string
  industry?: string
  skills?: string[]
  tags?: string[]
  note?: string
}) {
  const db = await getBackendAdmin()
  const email = input.email.trim().toLowerCase()
  const existingDocs = await db.from('app_docs').select('id,data').eq('collection', 'users')
  const existing = (existingDocs.data ?? []).find((row: any) => row.data?.email === email)
  if (existing) {
    console.log(`[skip] ${email} already exists (id=${existing.id})`)
    return existing.id as string
  }

  const created = localSignUpWithPassword({
    email,
    password: input.password,
    metadata: { name: input.name, ...(input.businessName ? { businessName: input.businessName } : {}) },
  })

  let userId: string
  if (created.ok) {
    userId = created.user.id
  } else {
    throw new Error(`Cannot create auth user ${email}: ${created.error}`)
  }

  const now = new Date().toISOString()
  await db.from('app_docs').upsert({
    collection: 'users',
    id: userId,
    data: {
      email,
      name: input.name,
      ...(input.businessName ? { businessName: input.businessName } : {}),
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.industry ? { industry: input.industry } : {}),
      role: input.role,
      preferredChannel: 'zalo',
      notificationPreferences: { draft: true, payment: true, marketing: false },
      skills: input.skills ?? [],
      tags: input.tags ?? [],
      note: input.note ?? '',
      maxQueue: 8,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    updated_at: now,
  })
  console.log(`[created] ${email} (${input.role}) -> id=${userId}`)
  return userId
}

async function main() {
  const db = await getBackendAdmin()
  const now = new Date().toISOString()

  // 1. Admin Studio (phải tạo đầu tiên)
  const adminId = await ensureLocalAccount({
    email: 'admin@aistudio.vn',
    password: 'Admin@123456',
    name: 'Longca Admin',
    role: 'admin',
    skills: ['logo', 'post', 'video', 'landing'],
  })

  await authStore.run(
    { authUserId: adminId, email: 'admin@aistudio.vn', metadata: { name: 'Longca Admin' } },
    async () => {
      const wf = await bootstrapStudioWorkforce()
      if (wf.createdCount > 0) {
        console.log(`[seeded] Bootstrapped Studio runtime & ${wf.createdCount} AI agents`)
      }
    },
  )

  // 2. Điều phối Studio (Manager)
  await ensureLocalAccount({
    email: 'manager@aistudio.vn',
    password: 'Staff@123456',
    name: 'Thảo Điều Phối',
    role: 'manager',
    skills: ['logo', 'post', 'video'],
  })

  // 3. Khách hàng mẫu (có sẵn 5.000.000đ Credit để test cọc & thanh toán)
  const customerId = await ensureLocalAccount({
    email: 'khach@mocan.vn',
    password: 'Khach@123456',
    name: 'Ngọc Hân',
    businessName: 'Quán Cà Phê Mộc An',
    phone: '0901234567',
    industry: 'Cà phê · F&B',
    role: 'customer',
    tags: ['Khách quen', 'VIP'],
    note: 'Tài khoản khách hàng dùng để kiểm thử đặt báo giá, thanh toán Credit & VietQR.',
  })

  const creditId = `seed-credit-${customerId}`
  const existingCredit = await db.from('app_docs').select('id').eq('collection', 'credit-transactions').eq('id', creditId).maybeSingle()
  if (!existingCredit.data) {
    await db.from('app_docs').upsert({
      collection: 'credit-transactions',
      id: creditId,
      data: {
        customer: customerId,
        amount: 5000000,
        text: 'Credit khởi tạo dùng để test đặt cọc & thanh toán',
        createdAt: now,
        updatedAt: now,
      },
      updated_at: now,
    })
    console.log('[seeded] +5.000.000đ credit for khach@mocan.vn')
  }

  // 4. Đối tác Freelancer
  const partnerId = await ensureLocalAccount({
    email: 'partner@aistudio.vn',
    password: 'Partner@123456',
    name: 'Minh Thiết Kế (Đối tác)',
    role: 'customer',
  })

  await db.from('app_docs').upsert({
    collection: 'partner-memberships',
    id: partnerId,
    data: {
      userId: partnerId,
      active: true,
      createdAt: now,
    },
    updated_at: now,
  })

  await db.from('app_docs').upsert({
    collection: 'partner-profiles',
    id: partnerId,
    data: {
      userId: partnerId,
      name: 'Minh Thiết Kế (Đối tác)',
      email: 'partner@aistudio.vn',
      bio: 'Chuyên thiết kế bộ nhận diện thương hiệu, social post & dựng video ngắn.',
      skills: ['logo', 'post', 'video'],
      bank: 'MB Bank ••••6789',
      portfolio: 'https://behance.net',
      share: 0.7,
      status: 'active',
      createdAt: now,
    },
    updated_at: now,
  })
  console.log('[seeded] Partner membership & active profile for partner@aistudio.vn')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
