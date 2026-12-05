import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { chunkKnowledge, retrieveKnowledge, sourceInScope, type KnowledgeScope, type KnowledgeSource, type KnowledgeRetriever } from '@/workos/lib/knowledge'
import { APIError } from '../payload-lite'

export async function knowledgeActor(manage = false) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.collection !== 'users') throw new APIError('Vui lòng đăng nhập.', 401)
  const staff = hasStaffPermission(user, 'agents.read')
  if (staff) {
    if (manage && !hasStaffPermission(user, 'agents.manage')) throw new APIError('Bạn chưa được cấp quyền duyệt kiến thức.', 403)
    return { user, staff: true, canManage: hasStaffPermission(user, 'agents.manage') }
  }
  if (manage || user.role !== 'customer') throw new APIError('Không có quyền quản lý kiến thức.', 403)
  const payload = await getPayloadClient()
  for (const collection of ['partner-memberships', 'shop-memberships', 'agent-memberships']) {
    if ((await payload.find({ collection, where: { userId: { equals: user.id }, active: { equals: true } }, overrideAccess: true, depth: 0, limit: 1 })).docs.length) throw new APIError('Dùng tài khoản khách hàng để quản lý kiến thức.', 403)
  }
  return { user, staff: false, canManage: false }
}
export async function knowledgeSources(): Promise<KnowledgeSource[]> {
  return (await (await getPayloadClient()).find({ collection: 'knowledge-sources', overrideAccess: true, depth: 0, limit: 0 })).docs as KnowledgeSource[]
}
export const jsonKnowledgeRetriever: KnowledgeRetriever = {
  async retrieve(query, scope, topK) { return retrieveKnowledge(await knowledgeSources(), query, scope, topK) },
}
export async function knowledgeOwner(scope: KnowledgeSource['scope'], ownerId: string, customerId?: string) {
  const payload = await getPayloadClient()
  if (scope === 'studio') {
    if (ownerId !== 'studio' || customerId) throw new APIError('Chủ sở hữu Studio không hợp lệ.', 400)
    return undefined
  }
  const collection = scope === 'brand' ? 'brand-kits' : scope === 'customer' ? 'users' : 'agent-configs'
  const owner = await payload.findByID({ collection, id: ownerId, depth: 0, overrideAccess: true })
  if (!owner || scope === 'customer' && (owner.role !== 'customer' || owner.active === false) || scope === 'brand' && owner.archived) throw new APIError('Chủ sở hữu không hợp lệ.', 400)
  const tenant = scope === 'brand' ? String(owner.customer) : scope === 'customer' ? ownerId : undefined
  if (customerId && tenant !== customerId) throw new APIError('Tài liệu không thuộc khách hàng này.', 403)
  return tenant
}
export async function validateKnowledgeScope(scope: KnowledgeScope) {
  if (scope.customerId) await knowledgeOwner('customer', scope.customerId)
  if (scope.brandId) {
    if (!scope.customerId) throw new APIError('Chọn khách hàng của thương hiệu.', 400)
    await knowledgeOwner('brand', scope.brandId, scope.customerId)
  }
  if (scope.agentId) await knowledgeOwner('agent', scope.agentId)
}
// Legacy Sales approval and knowledgeVersion gates remain authoritative for existing shop records.
export function legacySalesSources(sales: { customer: string; knowledge: { id: string; title: string; body: string; status: string; updatedAt: string }[] }): KnowledgeSource[] {
  return sales.knowledge.filter(k => k.status === 'approved').map(k => {
    const id = `sales-${sales.customer}-${k.id}`
    return { id, rootId: id, version: 1, scope: 'customer', ownerId: sales.customer, customerId: sales.customer, agentIds: [], kind: 'text', title: k.title, body: k.body, status: 'approved', createdBy: sales.customer, updatedAt: k.updatedAt, chunks: chunkKnowledge(id, k.body) }
  })
}
export function attachedKnowledge(source: KnowledgeSource, agentId: string) {
  return source.scope === 'studio' && source.agentIds.length === 0 || source.scope === 'agent' && source.ownerId === agentId || source.agentIds.includes(agentId)
}
