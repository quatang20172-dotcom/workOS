import type * as S from '../server/actions/review'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/review'

export const persistReviewBatch: typeof S.persistReviewBatch = (...args: unknown[]) => rpc('review', 'persistReviewBatch', args) as never
export const replyManagedReview: typeof S.replyManagedReview = (...args: unknown[]) => rpc('review', 'replyManagedReview', args) as never
export const setManagedReviewStatus: typeof S.setManagedReviewStatus = (...args: unknown[]) => rpc('review', 'setManagedReviewStatus', args) as never

export const listReviewParticipants: typeof S.listReviewParticipants = (...args: unknown[]) => rpc('review', 'listReviewParticipants', args) as never
export const sendReviewToAgent: typeof S.sendReviewToAgent = (...args: unknown[]) => rpc('review', 'sendReviewToAgent', args) as never
export const listReviewAgentReplies: typeof S.listReviewAgentReplies = (...args: unknown[]) => rpc('review', 'listReviewAgentReplies', args) as never
export const approveReviewAgentReply: typeof S.approveReviewAgentReply = (...args: unknown[]) => rpc('review', 'approveReviewAgentReply', args) as never
export const listReviewAgents: typeof S.listReviewAgents = (...args: unknown[]) => rpc('review', 'listReviewAgents', args) as never

export const listReviewUnread: typeof S.listReviewUnread = (...args: unknown[]) => rpc('review', 'listReviewUnread', args) as never
export const markReviewThreadRead: typeof S.markReviewThreadRead = (...args: unknown[]) => rpc('review', 'markReviewThreadRead', args) as never

export const getReviewReplyMediaUrl: typeof S.getReviewReplyMediaUrl = (...args: unknown[]) => rpc('review', 'getReviewReplyMediaUrl', args) as never
