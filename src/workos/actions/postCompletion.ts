import type * as S from '../server/actions/postCompletion'
import { rpc } from '../rpc.functions'
export const saveOrderFeedback: typeof S.saveOrderFeedback = (...args) => rpc('postCompletion', 'saveOrderFeedback', args)
export const getPostCompletion: typeof S.getPostCompletion = (...args) => rpc('postCompletion', 'getPostCompletion', args)
export const getFeedbackReport: typeof S.getFeedbackReport = (...args) => rpc('postCompletion', 'getFeedbackReport', args)
export const resolveOrderFeedback: typeof S.resolveOrderFeedback = (...args) => rpc('postCompletion', 'resolveOrderFeedback', args)
export const listDeliveryLibrary: typeof S.listDeliveryLibrary = (...args) => rpc('postCompletion', 'listDeliveryLibrary', args)
