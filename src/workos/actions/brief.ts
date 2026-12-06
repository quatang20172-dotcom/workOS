import type * as S from '../server/actions/brief'
import { rpc } from '../rpc.functions'
export const saveServiceBriefForm: typeof S.saveServiceBriefForm = (...args) => rpc('brief', 'saveServiceBriefForm', args)
export const uploadBriefMedia: typeof S.uploadBriefMedia = (...args) => rpc('brief', 'uploadBriefMedia', args)
export const getBriefMediaUrl: typeof S.getBriefMediaUrl = (...args) => rpc('brief', 'getBriefMediaUrl', args)
export const shareBriefDraft: typeof S.shareBriefDraft = (...args) => rpc('brief', 'shareBriefDraft', args)
