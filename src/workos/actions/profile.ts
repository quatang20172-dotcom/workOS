import type * as S from '../server/actions/profile'
import { rpc } from '../rpc.functions'
export const getOwnProfile: typeof S.getOwnProfile = (...args) => rpc('profile', 'getOwnProfile', args)
export const saveOwnProfile: typeof S.saveOwnProfile = (...args) => rpc('profile', 'saveOwnProfile', args)
export const saveOwnCapacity: typeof S.saveOwnCapacity = (...args) => rpc('profile', 'saveOwnCapacity', args)
export const uploadOwnAvatar: typeof S.uploadOwnAvatar = (...args) => rpc('profile', 'uploadOwnAvatar', args)
