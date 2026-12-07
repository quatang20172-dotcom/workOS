import type * as S from '../server/actions/delivery'
import { rpc } from '../rpc.functions'
export const listOrderAssets: typeof S.listOrderAssets = (...args) => rpc('delivery', 'listOrderAssets', args)
export const getOrderAssetUrl: typeof S.getOrderAssetUrl = (...args) => rpc('delivery', 'getOrderAssetUrl', args)
export const uploadOrderAsset: typeof S.uploadOrderAsset = (...args) => rpc('delivery', 'uploadOrderAsset', args)
export const submitOrderDraft: typeof S.submitOrderDraft = (...args) => rpc('delivery', 'submitOrderDraft', args)
export const assignOrderReviewer: typeof S.assignOrderReviewer = (...args) => rpc('delivery', 'assignOrderReviewer', args)
export const getOrderReceipt: typeof S.getOrderReceipt = (...args) => rpc('delivery', 'getOrderReceipt', args)
export const promoteAgentDraftAsset: typeof S.promoteAgentDraftAsset = (...args) => rpc('delivery', 'promoteAgentDraftAsset', args)
export const discardAgentDraftAsset: typeof S.discardAgentDraftAsset = (...args) => rpc('delivery', 'discardAgentDraftAsset', args)
