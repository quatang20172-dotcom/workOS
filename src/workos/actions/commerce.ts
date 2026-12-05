import type * as S from '../server/actions/commerce'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/commerce'

export const persistQuote: typeof S.persistQuote = (...args: unknown[]) => rpc('commerce', 'persistQuote', args) as never
export const rejectManagedQuote: typeof S.rejectManagedQuote = (...args: unknown[]) => rpc('commerce', 'rejectManagedQuote', args) as never
export const requoteManagedQuote: typeof S.requoteManagedQuote = (...args: unknown[]) => rpc('commerce', 'requoteManagedQuote', args) as never
export const cancelManagedOrder: typeof S.cancelManagedOrder = (...args: unknown[]) => rpc('commerce', 'cancelManagedOrder', args) as never
export const acceptManagedQuote: typeof S.acceptManagedQuote = (...args: unknown[]) => rpc('commerce', 'acceptManagedQuote', args) as never
export const persistStaffQuote: typeof S.persistStaffQuote = (...args: unknown[]) => rpc('commerce', 'persistStaffQuote', args) as never
export const askManagedOrderInput: typeof S.askManagedOrderInput = (...args: unknown[]) => rpc('commerce', 'askManagedOrderInput', args) as never
export const answerManagedOrderInput: typeof S.answerManagedOrderInput = (...args: unknown[]) => rpc('commerce', 'answerManagedOrderInput', args) as never
export const cancelStaffQuote: typeof S.cancelStaffQuote = (...args: unknown[]) => rpc('commerce', 'cancelStaffQuote', args) as never
