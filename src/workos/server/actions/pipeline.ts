import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import type { PipelineView } from '@/workos/lib/pipeline'
import { buildPipeline } from '../collections/pipeline-policy'
import { APIError } from '../payload-lite'

export async function getPipeline(): Promise<PipelineView> {
  const user = await appAuth.currentUser()
  if (!user || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (!hasStaffPermission(user, 'work.read')) throw new APIError('Bạn không có quyền xem pipeline.', 403)
  const payload = await getPayloadClient()
  const rows = async (collection: string) => (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs
  const [orders, quotes, workflows, services, users, agents, agentRuns] = await Promise.all(['orders', 'quotes', 'workflows', 'services', 'users', 'agent-configs', 'agent-runs'].map(rows))
  const requests = hasStaffPermission(user, 'conversations.manage') && hasStaffPermission(user, 'agents.read') ? await rows('work-requests') : []
  const now = Date.now()
  return { cards: buildPipeline(orders, quotes, workflows, services, [...users, ...agents], now, agentRuns, requests), generatedAt: now,
    canManage: hasStaffPermission(user, 'work.manage'), canApprove: hasStaffPermission(user, 'approvals.manage'), canRun: hasStaffPermission(user, 'agents.read') }
}
