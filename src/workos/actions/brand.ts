import type * as S from '../server/actions/brand'
import { rpc } from '../rpc.functions'
export const listBrandKits: typeof S.listBrandKits = (...args: unknown[]) => rpc('brand', 'listBrandKits', args) as never
export const getBrandKit: typeof S.getBrandKit = (...args: unknown[]) => rpc('brand', 'getBrandKit', args) as never
export const saveBrandKit: typeof S.saveBrandKit = (...args: unknown[]) => rpc('brand', 'saveBrandKit', args) as never
export const setDefaultBrandKit: typeof S.setDefaultBrandKit = (...args: unknown[]) => rpc('brand', 'setDefaultBrandKit', args) as never
export const archiveBrandKit: typeof S.archiveBrandKit = (...args: unknown[]) => rpc('brand', 'archiveBrandKit', args) as never
export const brandKitDigest: typeof S.brandKitDigest = (...args: unknown[]) => rpc('brand', 'brandKitDigest', args) as never
export const uploadBrandMedia: typeof S.uploadBrandMedia = (...args: unknown[]) => rpc('brand', 'uploadBrandMedia', args) as never
export const getBrandMediaUrl: typeof S.getBrandMediaUrl = (...args: unknown[]) => rpc('brand', 'getBrandMediaUrl', args) as never
