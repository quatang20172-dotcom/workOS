import { getManagedServices } from '@/workos/lib/services'
import { getManagedPlans } from '@/workos/lib/plans'

export async function getCatalog() {
  const [services, plans] = await Promise.all([getManagedServices(), getManagedPlans()])
  return { services, plans }
}
