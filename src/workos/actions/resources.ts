import type * as S from '../server/actions/resources'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/resources'

let storefrontRequest: ReturnType<typeof S.getResourceStorefront> | undefined

export const getResourceStorefront: typeof S.getResourceStorefront = () => {
  const fetchStorefront = () => rpc('resources', 'getResourceStorefront', []) as ReturnType<typeof S.getResourceStorefront>
  if (typeof window === 'undefined') return fetchStorefront()
  return storefrontRequest ??= fetchStorefront().finally(() => { storefrontRequest = undefined })
}
export const recommendResourcesForChat: typeof S.recommendResourcesForChat = (...args: unknown[]) => rpc('resources', 'recommendResourcesForChat', args) as never
export const getMyResourceLibrary: typeof S.getMyResourceLibrary = (...args: unknown[]) => rpc('resources', 'getMyResourceLibrary', args) as never
export const createResourcePurchase: typeof S.createResourcePurchase = (...args: unknown[]) => rpc('resources', 'createResourcePurchase', args) as never
export const trackResourceDownload: typeof S.trackResourceDownload = (...args: unknown[]) => rpc('resources', 'trackResourceDownload', args) as never
