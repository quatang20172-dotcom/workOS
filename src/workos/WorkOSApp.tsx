import App from '@/workos/legacy/App'
import { hydrateCatalog, hydratePlans } from '@/workos/legacy/lib/catalog'
import type { ManagedService } from '@/workos/lib/services'
import type { ManagedPlan } from '@/workos/lib/plans'

export default function WorkOSApp({ services, plans }: { services: ManagedService[]; plans: ManagedPlan[] }) {
  hydrateCatalog(services)
  hydratePlans(plans)
  return <App />
}
