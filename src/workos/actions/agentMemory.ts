import type * as S from '../server/actions/agentMemory'
import { rpc } from '../rpc.functions'
export const listAgentMemories: typeof S.listAgentMemories = (...args) => rpc('agentMemory', 'listAgentMemories', args)
export const proposeAgentMemory: typeof S.proposeAgentMemory = (...args) => rpc('agentMemory', 'proposeAgentMemory', args)
export const reviewAgentMemory: typeof S.reviewAgentMemory = (...args) => rpc('agentMemory', 'reviewAgentMemory', args)
export const draftAgentLesson: typeof S.draftAgentLesson = (...args) => rpc('agentMemory', 'draftAgentLesson', args)
export const consolidateAgentMemories: typeof S.consolidateAgentMemories = (...args) => rpc('agentMemory', 'consolidateAgentMemories', args)
