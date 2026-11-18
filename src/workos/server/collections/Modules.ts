import type { CollectionConfig } from '../payload-lite'
import { permitted, ownerOrPermitted } from '../appAccess'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'

// Module actions validate transitions and project fields; direct generic writes are not exposed by RPC.
export const ModuleCollections: CollectionConfig[] = [
  ...['agent-memberships', 'work-requests', 'mcp-connections', 'agent-skills', 'agent-tool-grants', 'tool-calls', 'sales-invoices', 'agent-credit-closings'].map(slug => ({ slug, access: { read: () => false, create: () => false, update: () => false, delete: () => false }, fields: [] })),
  { slug: 'agent-memories', access: { read: () => false, create: () => false, update: () => false, delete: () => false }, fields: [] },
  { slug: 'runtime-credentials', access: { read: () => false, create: () => false, update: () => false, delete: () => false }, fields: [] },
  { slug: 'runtime-configs', access: { read: permitted('agents.read'), create: permitted('agents.manage'), update: permitted('agents.manage'), delete: () => false }, fields: [] },
  { slug: 'agent-configs', access: { read: permitted('agents.read'), create: permitted('agents.manage'), update: permitted('agents.manage'), delete: () => false }, fields: [] },
  { slug: 'agent-runs', access: { read: permitted('agents.read'), create: permitted('work.manage'), update: permitted('work.manage'), delete: () => false }, fields: [] },
  { slug: 'sales-workspaces', access: { read: ownerOrPermitted('sales.manage'), create: ({ req }) => req.user?.role === 'customer' && req.user?.active !== false, update: ownerOrPermitted('sales.manage'), delete: () => false }, fields: [] },
  { slug: 'partner-memberships', access: { read: ({ req }) => hasStaffPermission(req.user, 'partners.manage') || (req.user ? { userId: { equals: req.user.id } } : false), create: permitted('team.manage'), update: permitted('team.manage'), delete: () => false }, fields: [] },
  { slug: 'shop-memberships', access: { read: () => false, create: () => false, update: () => false, delete: () => false }, fields: [] },
  { slug: 'partner-profiles', access: { read: ({ req }) => hasStaffPermission(req.user, 'partners.manage') || (req.user ? { userId: { equals: req.user.id } } : false), create: permitted('partners.manage'), update: permitted('partners.manage'), delete: () => false }, fields: [] },
  { slug: 'partner-offers', access: { read: permitted('partners.manage'), create: permitted('partners.manage'), update: permitted('partners.manage'), delete: () => false }, fields: [] },
  { slug: 'module-audit', access: { read: permitted('agents.read'), create: () => false, update: () => false, delete: () => false }, fields: [] },
  { slug: 'ai-access-state', access: { read: permitted('agents.manage'), create: () => false, update: () => false, delete: () => false }, fields: [] },
]