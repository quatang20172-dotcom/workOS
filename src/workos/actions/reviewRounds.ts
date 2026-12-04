import type * as S from '../server/actions/reviewRounds'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/reviewRounds'

export const listReviewRounds: typeof S.listReviewRounds = (...args: unknown[]) => rpc('reviewRounds', 'listReviewRounds', args) as never
