import type * as S from '../server/actions/reviewLinks'
import { rpc } from '../rpc.functions'
export const createReviewLink: typeof S.createReviewLink = (...args: unknown[]) => rpc('reviewLinks', 'createReviewLink', args) as never
export const revokeReviewLink: typeof S.revokeReviewLink = (...args: unknown[]) => rpc('reviewLinks', 'revokeReviewLink', args) as never
export const getPublicReview: typeof S.getPublicReview = (...args: unknown[]) => rpc('reviewLinks', 'getPublicReview', args) as never
export const decidePublicReview: typeof S.decidePublicReview = (...args: unknown[]) => rpc('reviewLinks', 'decidePublicReview', args) as never

export const updatePublicReviewThread: typeof S.updatePublicReviewThread = (...args: unknown[]) => rpc('reviewLinks', 'updatePublicReviewThread', args) as never

export const getPublicReviewReplyMediaUrl: typeof S.getPublicReviewReplyMediaUrl = (...args: unknown[]) => rpc('reviewLinks', 'getPublicReviewReplyMediaUrl', args) as never

export const markPublicReviewThreadRead: typeof S.markPublicReviewThreadRead = (...args: unknown[]) => rpc('reviewLinks', 'markPublicReviewThreadRead', args) as never
