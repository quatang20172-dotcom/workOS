import type * as S from '../server/actions/dataRequests'
import { rpc } from '../rpc.functions'
export type { DataRequest } from '../server/actions/dataRequests'
export const exportOwnData: typeof S.exportOwnData = (...args: unknown[]) => rpc('dataRequests', 'exportOwnData', args) as never
export const listOwnDataRequests: typeof S.listOwnDataRequests = (...args: unknown[]) => rpc('dataRequests', 'listOwnDataRequests', args) as never
export const requestAccountDeletion: typeof S.requestAccountDeletion = (...args: unknown[]) => rpc('dataRequests', 'requestAccountDeletion', args) as never
export const handleDataRequest: typeof S.handleDataRequest = (...args: unknown[]) => rpc('dataRequests', 'handleDataRequest', args) as never
