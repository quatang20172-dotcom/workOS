import type * as S from '../server/actions/reviewRounds'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/reviewRounds'

export const listReviewRounds: typeof S.listReviewRounds = (...args: unknown[]) => rpc('reviewRounds', 'listReviewRounds', args) as never

export const openReviewRound: typeof S.openReviewRound = (...args: unknown[]) => rpc('reviewRounds', 'openReviewRound', args) as never

export const decideReviewRound: typeof S.decideReviewRound = (...args: unknown[]) => rpc('reviewRounds', 'decideReviewRound', args) as never

export const setReviewDue: typeof S.setReviewDue = (...args: unknown[]) => rpc('reviewRounds', 'setReviewDue', args) as never

export const acceptReviewMinorChanges: typeof S.acceptReviewMinorChanges = (...args: unknown[]) => rpc('reviewRounds', 'acceptReviewMinorChanges', args) as never
