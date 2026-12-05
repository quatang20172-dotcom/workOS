import type * as S from '../server/actions/productionPlanning'
import { rpc } from '../rpc.functions'
export const getProductionPlanning: typeof S.getProductionPlanning = (...args) => rpc('productionPlanning', 'getProductionPlanning', args)
export const saveProductionSettings: typeof S.saveProductionSettings = (...args) => rpc('productionPlanning', 'saveProductionSettings', args)
export const assignProductionOrder: typeof S.assignProductionOrder = (...args) => rpc('productionPlanning', 'assignProductionOrder', args)
