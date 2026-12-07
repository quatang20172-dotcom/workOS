import type * as S from '../server/actions/growth'
import { rpc } from '../rpc.functions'
export type { GrowthData, GrowthCode } from '../server/actions/growth'
export const getGrowthData: typeof S.getGrowthData = (...args: unknown[]) => rpc('growth', 'getGrowthData', args) as never
export const saveSegment: typeof S.saveSegment = (...args: unknown[]) => rpc('growth', 'saveSegment', args) as never
export const archiveSegment: typeof S.archiveSegment = (...args: unknown[]) => rpc('growth', 'archiveSegment', args) as never
export const savePromotion: typeof S.savePromotion = (...args: unknown[]) => rpc('growth', 'savePromotion', args) as never
export const setPromotionStatus: typeof S.setPromotionStatus = (...args: unknown[]) => rpc('growth', 'setPromotionStatus', args) as never
export const generatePromotionCodes: typeof S.generatePromotionCodes = (...args: unknown[]) => rpc('growth', 'generatePromotionCodes', args) as never
export const applyQuotePromotion: typeof S.applyQuotePromotion = (...args: unknown[]) => rpc('growth', 'applyQuotePromotion', args) as never
export const removeQuotePromotion: typeof S.removeQuotePromotion = (...args: unknown[]) => rpc('growth', 'removeQuotePromotion', args) as never
export const applyMyQuoteCode: typeof S.applyMyQuoteCode = (...args: unknown[]) => rpc('growth', 'applyMyQuoteCode', args) as never
export const removeMyQuoteCode: typeof S.removeMyQuoteCode = (...args: unknown[]) => rpc('growth', 'removeMyQuoteCode', args) as never
