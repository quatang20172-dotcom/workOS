import { AsyncLocalStorage } from 'node:async_hooks'
export const requestContext = new AsyncLocalStorage<{ requestId: string }>()
export function logRequestError(event = 'server_error') {
  // Fixed event names only: never log exception messages, URLs, bodies, headers or identity.
  console.error({ event, requestId: requestContext.getStore()?.requestId ?? crypto.randomUUID() })
}
