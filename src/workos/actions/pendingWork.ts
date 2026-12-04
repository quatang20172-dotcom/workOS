import type * as S from '../server/actions/pendingWork'
import { rpc } from '../rpc.functions'
export const listPendingWork: typeof S.listPendingWork = (...args: unknown[]) => rpc('pendingWork', 'listPendingWork', args) as never
