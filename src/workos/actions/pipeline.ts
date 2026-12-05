import type * as S from '../server/actions/pipeline'
import { rpc } from '../rpc.functions'
export const getPipeline: typeof S.getPipeline = (...args: unknown[]) => rpc('pipeline', 'getPipeline', args) as never
