import type * as S from '../server/actions/payment'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/payment'

export const approveManagedDraft: typeof S.approveManagedDraft = (...args: unknown[]) => rpc('payment', 'approveManagedDraft', args) as never
export const createManagedRevisionPayment: typeof S.createManagedRevisionPayment = (...args: unknown[]) => rpc('payment', 'createManagedRevisionPayment', args) as never
export const createManagedPlanPayment: typeof S.createManagedPlanPayment = (...args: unknown[]) => rpc('payment', 'createManagedPlanPayment', args) as never
export const payManagedFinalWithCredit: typeof S.payManagedFinalWithCredit = (...args: unknown[]) => rpc('payment', 'payManagedFinalWithCredit', args) as never
export const cancelManagedSubscription: typeof S.cancelManagedSubscription = (...args: unknown[]) => rpc('payment', 'cancelManagedSubscription', args) as never
export const renewManagedPayment: typeof S.renewManagedPayment = (...args: unknown[]) => rpc('payment', 'renewManagedPayment', args) as never
export const settleManagedPayment: typeof S.settleManagedPayment = (...args: unknown[]) => rpc('payment', 'settleManagedPayment', args) as never
export const payManagedDepositWithCredit: typeof S.payManagedDepositWithCredit = (...args: unknown[]) => rpc('payment', 'payManagedDepositWithCredit', args) as never
export const payManagedPartialDepositWithCredit: typeof S.payManagedPartialDepositWithCredit = (...args: unknown[]) => rpc('payment', 'payManagedPartialDepositWithCredit', args) as never
export const confirmManualDeposit: typeof S.confirmManualDeposit = (...args: unknown[]) => rpc('payment', 'confirmManualDeposit', args) as never
