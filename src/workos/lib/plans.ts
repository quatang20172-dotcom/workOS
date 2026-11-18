import { getPayloadClient } from '@/workos/lib/payload'

export type ManagedPlan = {
  code: string
  name: string
  price: number
  creditAmount: number
  parallelJobs: number
  perks: { label: string }[]
}

export const getManagedPlans = (
  async (): Promise<ManagedPlan[]> => {
    const payload = await getPayloadClient()
    const result = await payload.find({
      collection: 'plans',
      where: { active: { equals: true } },
      sort: 'price',
      limit: 20,
      depth: 0,
      overrideAccess: false,
    })
    return result.docs.map((plan) => ({
      code: plan.code,
      name: plan.name,
      price: plan.price,
      creditAmount: plan.creditAmount,
      parallelJobs: plan.parallelJobs,
      perks: plan.perks,
    }))
  })
