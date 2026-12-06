import { createHash } from 'node:crypto'
import { APIError } from '../payload-lite'

const sends = new Map<string, Promise<unknown>>()

export function serializeChatSend<T>(customer: string, send: () => Promise<T>): Promise<T> {
  const previous = sends.get(customer) ?? Promise.resolve()
  const job = previous.catch(() => {}).then(send)
  sends.set(customer, job)
  return job.finally(() => { if (sends.get(customer) === job) sends.delete(customer) })
}

export function chatRecordId(...parts: string[]) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}

export function chatQuoteId(customer: string, code: string) {
  return /^BG-CHAT-[0-9A-F]{24}$/.test(code) ? chatRecordId('quote', customer, code) : undefined
}

export function chatMessageIdentity(clientMessageId: string | undefined, customer: string, actor: string, sender: string) {
  if (clientMessageId === undefined) return {}
  if (typeof clientMessageId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(clientMessageId)) {
    throw new APIError('Mã gửi tin nhắn không hợp lệ.', 400)
  }
  const id = chatRecordId(customer, actor, sender, clientMessageId)
  return { id, metadata: { clientMessageId, actor } }
}
