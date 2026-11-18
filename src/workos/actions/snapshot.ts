import type * as S from '../server/actions/snapshot'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/snapshot'

export const getAppSnapshot: typeof S.getAppSnapshot = (...args: unknown[]) => rpc('snapshot', 'getAppSnapshot', args) as never
