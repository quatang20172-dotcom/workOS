import type * as S from '../server/actions/resourceAdmin'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/resourceAdmin'

export const listAdminProducts: typeof S.listAdminProducts = (...a: unknown[]) => rpc('resourceAdmin', 'listAdminProducts', a) as never
export const saveAdminProduct: typeof S.saveAdminProduct = (...a: unknown[]) => rpc('resourceAdmin', 'saveAdminProduct', a) as never
export const addCouponCodes: typeof S.addCouponCodes = (...a: unknown[]) => rpc('resourceAdmin', 'addCouponCodes', a) as never
export const deleteAdminProduct: typeof S.deleteAdminProduct = (...a: unknown[]) => rpc('resourceAdmin', 'deleteAdminProduct', a) as never
