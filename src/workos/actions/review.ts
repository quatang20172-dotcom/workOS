import type * as S from '../server/actions/review'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/review'

export const persistReviewBatch: typeof S.persistReviewBatch = (...args: unknown[]) => rpc('review', 'persistReviewBatch', args) as never
export const replyManagedReview: typeof S.replyManagedReview = (...args: unknown[]) => rpc('review', 'replyManagedReview', args) as never
export const setManagedReviewStatus: typeof S.setManagedReviewStatus = (...args: unknown[]) => rpc('review', 'setManagedReviewStatus', args) as never

export const listReviewParticipants: typeof S.listReviewParticipants = (...args: unknown[]) => rpc('review', 'listReviewParticipants', args) as never
