import { accounts, pipelineBrand, projectNames, proofLabel, reviewBrand, reviewCases } from './data'
import { authStore } from '../src/workos/lib/app-auth'
import { completeAppOnboarding, localSignUp } from '../src/workos/server/actions/appAuth'
import { acceptManagedQuote, persistQuote } from '../src/workos/server/actions/commerce'
import { assignOrderReviewer, submitOrderDraft, uploadOrderAsset } from '../src/workos/server/actions/delivery'
import { getPublicLegal } from '../src/workos/server/actions/legal'
import { payManagedDepositWithCredit } from '../src/workos/server/actions/payment'
import { updateManagedOrder } from '../src/workos/server/actions/staff'
import { getBackendAdmin, isLocalBackendMode, localSignInWithPassword } from '../src/workos/server/local-backend.server'

const proofPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAAA8CAIAAAAfXYiZAAAAhElEQVR4nO3QQQnAMBAAwQirgDqryj4qpBATB5vHwBrYWd/7T3Vfz4ENDi5YsGDBgnVQsGDByoMFC1YeLFiw8mDBgpUHCxasPFiwYOXBggUrDxYsWHmwYMHKgwULVh4sWLDyYMGClQcLFqw8WLBg5cGCBSsPFixYebBgwcqDBQtW3uDgBtvzOuX7dI5kAAAAAElFTkSuQmCC'

function succeeded<T extends { ok: boolean }>(result: T): asserts result is Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`E2E fixture failed: ${'error' in result ? result.error : 'unknown error'}`)
}

export async function seed() {
  if (!isLocalBackendMode()) throw new Error('E2E requires the local backend')
  const { legalVersion } = await getPublicLegal()
  const first = await localSignUp({ ...accounts.admin, consent: true, consentVersion: legalVersion })
  if (!first.localMode || !first.ok || first.role !== 'admin') throw new Error('An empty local database is required for E2E')
  const next = await localSignUp({ ...accounts.customer, consent: true, consentVersion: legalVersion })
  if (!next.localMode || !next.ok || next.role !== 'customer') throw new Error('Could not create the E2E customer')

  const admin = localSignInWithPassword(accounts.admin)
  const customer = localSignInWithPassword(accounts.customer)
  succeeded(admin)
  succeeded(customer)
  const as = <T>(actor: typeof admin | typeof customer, work: () => Promise<T>) =>
    authStore.run({ authUserId: actor.user.id, email: actor.user.email, metadata: actor.user.user_metadata }, work)

  succeeded(await as(customer, completeAppOnboarding))
  const db = await getBackendAdmin()
  const credit = await db.from('app_docs').upsert({
    collection: 'credit-transactions', id: `e2e-credit-${customer.user.id}`,
    data: { customer: customer.user.id, amount: 10_000_000, text: 'E2E local fixture' },
  })
  if (credit.error) throw new Error('Could not seed E2E credit')

  async function activeOrder(brand: string, quoteCode: string) {
    return as(customer, async () => {
      succeeded(await persistQuote({
        code: quoteCode, serviceCode: 'logo', brand, brief: 'Thiết kế logo cho cửa hàng mẫu',
        briefFormVersion: 1, briefAnswers: { goal: 'Ra mắt bộ nhận diện', audience: 'Khách quanh cửa hàng', style: 'Tối giản' },
        options: [], rush: false,
      }))
      const order = await acceptManagedQuote(quoteCode)
      succeeded(order)
      succeeded(await payManagedDepositWithCredit(order.orderCode))
      return order.orderCode
    })
  }

  for (const project of projectNames) {
    await activeOrder(pipelineBrand(project), `BG-E2E-${project}-pipeline`)
    for (const decision of reviewCases) {
      const code = await activeOrder(reviewBrand(project, decision), `BG-E2E-${project}-${decision}`)
      await as(admin, async () => {
        succeeded(await assignOrderReviewer({ code, reviewer: admin.user.id }))
        await uploadOrderAsset({ code, kind: 'preview', label: proofLabel,
          upload: { name: 'proof.png', type: 'image/png', dataUrl: proofPng } })
        succeeded(await submitOrderDraft(code))
        succeeded(await updateManagedOrder(code, { type: 'approve' }))
      })
    }
  }
}
