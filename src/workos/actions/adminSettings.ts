import type * as S from '../server/actions/adminSettings'
import { rpc } from '../rpc.functions'
export const getAdminSettings: typeof S.getAdminSettings = (...args) => rpc('adminSettings', 'getAdminSettings', args)
export const saveAdminSettings: typeof S.saveAdminSettings = (...args) => rpc('adminSettings', 'saveAdminSettings', args)
export const checkPaymentSettings: typeof S.checkPaymentSettings = (...args) => rpc('adminSettings', 'checkPaymentSettings', args)
