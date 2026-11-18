import type * as S from '../server/actions/conversation'
import { rpc } from '../rpc.functions'
export type * from '../server/actions/conversation'

export const persistConversationTurn: typeof S.persistConversationTurn = (...args: unknown[]) => rpc('conversation', 'persistConversationTurn', args) as never
export const getStaffInbox: typeof S.getStaffInbox = (...args: unknown[]) => rpc('conversation', 'getStaffInbox', args) as never
export const persistStaffMessage: typeof S.persistStaffMessage = (...args: unknown[]) => rpc('conversation', 'persistStaffMessage', args) as never
export const updateStaffConversation: typeof S.updateStaffConversation = (...args: unknown[]) => rpc('conversation', 'updateStaffConversation', args) as never
export const markStaffConversationRead: typeof S.markStaffConversationRead = (...args: unknown[]) => rpc('conversation', 'markStaffConversationRead', args) as never
