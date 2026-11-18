import type * as S from '../server/actions/operations'
import { rpc } from '../rpc.functions'
export const getOperationsReport: typeof S.getOperationsReport = (...args) => rpc('operations', 'getOperationsReport', args)
export const inviteAgentOperator: typeof S.inviteAgentOperator = (...args) => rpc('operations', 'inviteAgentOperator', args)
export const listAgentOperators: typeof S.listAgentOperators = (...args) => rpc('operations', 'listAgentOperators', args)
export const setAgentOperator: typeof S.setAgentOperator = (...args) => rpc('operations', 'setAgentOperator', args)