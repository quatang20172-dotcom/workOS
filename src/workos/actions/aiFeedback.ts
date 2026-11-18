import type * as S from '../server/actions/aiFeedback'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/aiFeedback'

export const prioritizeFeedback: typeof S.prioritizeFeedback = (...args: unknown[]) => rpc('aiFeedback', 'prioritizeFeedback', args) as never
