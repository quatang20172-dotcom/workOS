import type * as S from '../server/actions/insights'
import { rpc } from '../rpc.functions'
export const getQualityScorecard: typeof S.getQualityScorecard = (...args: unknown[]) => rpc('insights', 'getQualityScorecard', args) as never
