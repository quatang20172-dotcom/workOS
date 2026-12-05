import type * as S from '../server/actions/agentImprovement'
import { rpc } from '../rpc.functions'
export const getAgentImprovement: typeof S.getAgentImprovement = (...args) => rpc('agentImprovement', 'getAgentImprovement', args)
export const collectAgentSignals: typeof S.collectAgentSignals = (...args) => rpc('agentImprovement', 'collectAgentSignals', args)
export const proposeAgentImprovement: typeof S.proposeAgentImprovement = (...args) => rpc('agentImprovement', 'proposeAgentImprovement', args)
export const updateAgentImprovement: typeof S.updateAgentImprovement = (...args) => rpc('agentImprovement', 'updateAgentImprovement', args)
export const runAgentImprovementEval: typeof S.runAgentImprovementEval = (...args) => rpc('agentImprovement', 'runAgentImprovementEval', args)
