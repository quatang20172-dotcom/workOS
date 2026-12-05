import type * as S from '../server/actions/notificationOutbox'
import { rpc } from '../rpc.functions'
export const getNotificationOutbox: typeof S.getNotificationOutbox = (...args) => rpc('notificationOutbox', 'getNotificationOutbox', args)
export const saveNotificationOutbox: typeof S.saveNotificationOutbox = (...args) => rpc('notificationOutbox', 'saveNotificationOutbox', args)
export const runNotificationOutbox: typeof S.runNotificationOutbox = (...args) => rpc('notificationOutbox', 'runNotificationOutbox', args)
export const retryNotificationOutbox: typeof S.retryNotificationOutbox = (...args) => rpc('notificationOutbox', 'retryNotificationOutbox', args)
export const testNotificationOutbox: typeof S.testNotificationOutbox = (...args) => rpc('notificationOutbox', 'testNotificationOutbox', args)
