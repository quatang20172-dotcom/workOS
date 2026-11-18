import type * as S from '../server/actions/workforce'
import { rpc } from '../rpc.functions'
export type { WorkRequest, WorkforceSnapshot, McpConnection, AgentSkill, ToolGrant, ToolCall } from '../lib/workforce'
export const getWorkforce: typeof S.getWorkforce = (...args: unknown[]) => rpc('workforce', 'getWorkforce', args) as never
export const createWorkRequest: typeof S.createWorkRequest = (...args: unknown[]) => rpc('workforce', 'createWorkRequest', args) as never
export const assignWorkRequest: typeof S.assignWorkRequest = (...args: unknown[]) => rpc('workforce', 'assignWorkRequest', args) as never
export const guideWorkRequest: typeof S.guideWorkRequest = (...args: unknown[]) => rpc('workforce', 'guideWorkRequest', args) as never
export const runWorkRequest: typeof S.runWorkRequest = (...args: unknown[]) => rpc('workforce', 'runWorkRequest', args) as never
export const reviewWorkRequest: typeof S.reviewWorkRequest = (...args: unknown[]) => rpc('workforce', 'reviewWorkRequest', args) as never
export const deliverWorkRequest: typeof S.deliverWorkRequest = (...args: unknown[]) => rpc('workforce', 'deliverWorkRequest', args) as never
export const saveMcpConnection: typeof S.saveMcpConnection = (...args: unknown[]) => rpc('workforce', 'saveMcpConnection', args) as never
export const saveAgentSkill: typeof S.saveAgentSkill = (...args: unknown[]) => rpc('workforce', 'saveAgentSkill', args) as never
export const saveToolGrant: typeof S.saveToolGrant = (...args: unknown[]) => rpc('workforce', 'saveToolGrant', args) as never
export const reviewToolCall: typeof S.reviewToolCall = (...args: unknown[]) => rpc('workforce', 'reviewToolCall', args) as never
export const getAgentCostReport: typeof S.getAgentCostReport = (...args: unknown[]) => rpc('workforce', 'getAgentCostReport', args) as never
export const getWorkServices: typeof S.getWorkServices = (...args: unknown[]) => rpc('workforce', 'getWorkServices', args) as never
