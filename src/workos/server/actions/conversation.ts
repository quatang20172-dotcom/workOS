// @ts-nocheck -- ported verbatim from the Figma Make source; types came from generated CMS types.


import type { User } from '@/workos/server/types'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { APIError } from '../payload-lite'
import { chatMessageIdentity, chatRecordId, serializeChatSend } from '../collections/chat-send'
import { persistQuote } from './commerce'
import { recordNotificationEvents } from '../notification-action-hooks.server'
import { recommendResourcesForChat } from './resources'

import { randomUUID } from 'node:crypto'
import { getBackendAdmin, isLocalBackendMode } from '../local-backend.server'
import { chatQuoteInput } from '../collections/chat-quote'
import { prepareQuoteChange } from '../collections/Quotes'
import { notificationChannels, notificationContent } from '@/workos/lib/notification-outbox'
import { outboxSettings, planOutboxEntry } from '../notification-outbox.server'

async function atomicChatSend(customer: string, actor: string, sender: 'client' | 'owner', send: Record<string, unknown>) {
  const db = await getBackendAdmin()
  const { data, error } = await db.rpc('workos_atomic_chat_send', { p_customer: customer, p_actor: actor, p_sender: sender, p_send: send })
  if (error) throw new APIError(error.message)
  return data
}

type ConversationTurn = {
  clientText: string
  clientMessageId?: string
  quote?: Omit<Parameters<typeof persistQuote>[0], 'code'>
  assistantText?: string
  quoteCode?: string
  handoff?: boolean
}

export async function persistConversationTurn(input: ConversationTurn): Promise<{ ok: boolean; message?: { id: string; text: string }; assistantId?: string; quoteCode?: string; error?: string }> {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.active === false || user.collection !== 'users' || user.role !== 'customer') return { ok: false }
  const clientText = input.clientText.trim().slice(0, 4000)
  const assistantText = input.assistantText?.trim().slice(0, 4000)
  if (!clientText) return { ok: false }
  const payload = await getPayloadClient()
  const identity = chatMessageIdentity(input.clientMessageId, user.id, user.id, 'client')
  if (!isLocalBackendMode()) {
    const existing = await existingChatMessage(payload, user, identity)
    if (existing) return atomicChatSend(user.id, user.id, 'client', { draftId: input.clientMessageId, messageId: existing.id })
    const messageId = identity.id ?? chatRecordId('chat', user.id, randomUUID())
    const assistantId = assistantText ? chatMessageIdentity(input.clientMessageId, user.id, user.id, 'assistant').id ?? chatRecordId('assistant', messageId) : undefined
    const quoteCode = input.quote ? `BG-CHAT-${messageId.slice(0, 24).toUpperCase()}` : input.quoteCode
    let quote, outbox, resources
    if (input.quote) {
      const prepared = await chatQuoteInput(payload, user, { ...input.quote, code: quoteCode })
      if (!prepared.ok) return prepared
      if (!prepared.existing) {
        quote = await prepareQuoteChange({ data: prepared.data, operation: 'create', req: { payload, user, context: { trustedQuoteCode: quoteCode } } })
      }
      const source = quote ?? prepared.existing
      if (source.status === 'sent') {
        const settings = await outboxSettings()
        const candidate = { event: 'quote_sent' as const, job: `quote:${source.id}`, recipient: user.id, payload: notificationContent('quote_sent', quoteCode, true) }
        outbox = notificationChannels.map(channel => planOutboxEntry(candidate, settings, user.notificationPreferences, channel))
      }
    }
    if (assistantText) {
      const recommendations = await recommendResourcesForChat(clientText)
      if (recommendations.length) {
        const products = await payload.find({ collection: 'digital-products', where: { slug: { in: recommendations.map(item => item.slug) } }, limit: 3, depth: 0, user, overrideAccess: false })
        resources = products.docs.map(product => String(product.id))
      }
    }
    return atomicChatSend(user.id, user.id, 'client', { draftId: input.clientMessageId, messageId, assistantId, assistantText, text: clientText,
      quoteCode, quote, outbox, resources, conversationId: chatRecordId('conversation', user.id), handoff: Boolean(input.handoff) })
  }
  return serializeChatSend(String(user.id), async () => {
    const quoteCode = input.quote && identity.id ? `BG-CHAT-${identity.id.slice(0, 24).toUpperCase()}` : input.quoteCode
    const assistantIdentity = chatMessageIdentity(input.clientMessageId, user.id, user.id, 'assistant')
    const existing = await existingChatMessage(payload, user, identity)
    if (existing) return { ok: true, message: { id: existing.id, text: existing.text }, quoteCode: existing.quoteCode, assistantId: existing.assistantId }
    if (input.quote) {
      if (!quoteCode) return { ok: false }
      const result = await persistQuote({ ...input.quote, code: quoteCode })
      if (!result.ok) return result
      await recordNotificationEvents()
    }
    const found = await payload.find({
      collection: 'conversations',
      where: { customer: { equals: user.id } },
      limit: 1,
      depth: 0,
      user,
      overrideAccess: false,
    })
    const previousReply = assistantText ? await existingChatMessage(payload, user, assistantIdentity) : undefined
    const now = previousReply?.createdAt
      ? new Date(Date.parse(previousReply.createdAt) - 1).toISOString()
      : new Date().toISOString()
    const conversation = found.docs[0] ?? await payload.create({
      collection: 'conversations',
      data: { id: identity.id ? chatRecordId('conversation', user.id) : undefined, subject: 'Tư vấn dịch vụ', customer: user.id, handoff: Boolean(input.handoff), lastMessageAt: now },
      user,
      overrideAccess: false,
    })
    let assistantId = previousReply?.id
    if (assistantText && !previousReply) {
      let quote: string | undefined
      let resources: string[] | undefined
      if (quoteCode) {
        const quotes = await payload.find({
          collection: 'quotes',
          where: { code: { equals: quoteCode } },
          limit: 1,
          depth: 0,
          user,
          overrideAccess: false,
        })
        quote = quotes.docs[0]?.id
      }
      const recommendations = await recommendResourcesForChat(clientText)
      if (recommendations.length) {
        const products = await payload.find({
          collection: 'digital-products',
          where: { slug: { in: recommendations.map((item) => item.slug) } },
          limit: 3,
          depth: 0,
          user,
          overrideAccess: false,
        })
        resources = products.docs.map((product) => String(product.id))
      }
      const reply = await payload.create({
        collection: 'messages',
        data: { conversation: conversation.id, customer: user.id, sender: 'assistant', text: assistantText, quote, resources, ...assistantIdentity, createdAt: new Date(Date.parse(now) + 1).toISOString() } as never,
        context: { trustedSender: 'assistant' },
        user,
        overrideAccess: false,
      })
      assistantId = String(reply.id)
    }
    await payload.update({
      collection: 'conversations',
      id: conversation.id,
      data: { handoff: Boolean(input.handoff), lastMessageAt: conversation.lastMessageAt > now ? conversation.lastMessageAt : now },
      user,
      overrideAccess: false,
    })
    const message = await payload.create({
      collection: 'messages',
      data: { conversation: conversation.id, customer: user.id, sender: 'client', text: clientText, createdAt: now, ...identity,
        ...(identity.metadata ? { metadata: { ...identity.metadata, quoteCode, assistantId } } : {}) },
      user,
      overrideAccess: false,
    })
    return { ok: true, message: { id: String(message.id), text: message.text }, quoteCode, assistantId }
  })
}

export type StaffInboxSnapshot = {
  customers: {
    id: string; name: string; contact: string; email: string; phone: string; industry: string; taxId: string
    channel: 'email' | 'zalo' | 'phone'; createdAt: number; tags: string[]; note: string
  }[]
  threads: {
    id: string; customer: string
    messages: { id: string; from: 'ai' | 'me' | 'owner'; text: string; t: number; quoteCode?: string }[]
    handoff: boolean; takeover: boolean; unread: number; note: string
  }[]
}

const staffUser = async () => {
  const user = await appAuth.currentUser() as User | null
  return user?.collection === 'users' && hasStaffPermission(user, 'conversations.manage') ? user : null
}

const relationID = (value: unknown) => String(typeof value === 'object' && value && 'id' in value ? (value as { id: string }).id : value ?? '')

export async function getStaffInbox(): Promise<{ ok: true; snapshot: StaffInboxSnapshot } | { ok: false; error: string }> {
  const user = await staffUser()
  if (!user) return { ok: false, error: 'Bạn không có quyền truy cập hộp thư.' }
  const payload = await getPayloadClient()
  const [conversations, messages, quotes, customers] = await Promise.all([
    payload.find({ collection: 'conversations', limit: 100, sort: '-lastMessageAt,id', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'messages', limit: 500, sort: 'createdAt', depth: 0, user, overrideAccess: false }),
    payload.find({ collection: 'quotes', limit: 200, depth: 0, user, overrideAccess: false }),
    hasStaffPermission(user, 'customers.read')
      ? payload.find({ collection: 'users', where: { role: { equals: 'customer' } }, limit: 200, depth: 0, user, overrideAccess: false })
      : Promise.resolve({ docs: [] }),
  ])
  const quoteCodeByID = new Map(quotes.docs.map((quote) => [String(quote.id), quote.code]))
  const canonicalThreads = new Map<string, typeof conversations.docs[number]>()
  for (const conversation of conversations.docs) {
    const customerID = relationID(conversation.customer)
    if (!canonicalThreads.has(customerID)) canonicalThreads.set(customerID, conversation)
  }
  const messagesByCustomer = new Map<string, typeof messages.docs>()
  for (const message of messages.docs) {
    const customerID = relationID(message.customer)
    const rows = messagesByCustomer.get(customerID)
    if (rows) rows.push(message)
    else messagesByCustomer.set(customerID, [message])
  }
  return {
    ok: true,
    snapshot: {
      customers: customers.docs.map((customer) => ({
        id: String(customer.id),
        name: customer.businessName || customer.name,
        contact: customer.name,
        email: customer.email,
        phone: customer.phone ?? '',
        industry: customer.industry ?? '',
        taxId: customer.taxId ?? '',
        channel: (customer.preferredChannel ?? 'email') as 'email' | 'zalo' | 'phone',
        createdAt: new Date(customer.createdAt).getTime(),
        tags: Array.isArray(customer.tags) ? customer.tags : [],
        note: typeof customer.note === 'string' ? customer.note : '',
      })),
      threads: [...canonicalThreads.values()].map((conversation) => {
        const customerID = relationID(conversation.customer)
        const rows = messagesByCustomer.get(customerID) ?? []
        return {
          id: customerID,
          customer: customerID,
          messages: rows.map((message) => ({
            id: String(message.id),
            from: message.sender === 'client' ? 'me' as const : message.sender === 'owner' ? 'owner' as const : 'ai' as const,
            text: message.text,
            t: new Date(message.createdAt).getTime(),
            quoteCode: quoteCodeByID.get(relationID(message.quote)),
          })),
          handoff: Boolean(conversation.handoff),
          takeover: Boolean(conversation.takeover),
          unread: rows.filter((message) => message.sender === 'client' && !message.readAt).length,
          note: conversation.internalNote ?? '',
        }
      }),
    },
  }
}

const conversationForCustomer = async (payload: Awaited<ReturnType<typeof getPayloadClient>>, user: User, customerID: string) => {
  const result = await payload.find({
    collection: 'conversations',
    where: { customer: { equals: customerID } },
    limit: 1,
    sort: '-lastMessageAt,id',
    depth: 0,
    user,
    overrideAccess: false,
  })
  return result.docs[0]
}

async function existingChatMessage(payload: Awaited<ReturnType<typeof getPayloadClient>>, user: User, identity: ReturnType<typeof chatMessageIdentity>) {
  if (!identity.id) return undefined
  const message = await payload.findByID({ collection: 'messages', id: identity.id, depth: 0, user, overrideAccess: false }).catch((error: unknown) => {
    if (error instanceof APIError && error.status === 404) return undefined
    throw error
  })
  if (message && message.metadata?.clientMessageId === identity.metadata?.clientMessageId && message.metadata?.actor === identity.metadata?.actor) {
    return { id: String(message.id), text: String(message.text), createdAt: message.createdAt, quoteCode: message.metadata.quoteCode, assistantId: message.metadata.assistantId }
  }
}

export async function persistStaffMessage(customerID: string, text: string, quoteCode?: string, clientMessageId?: string): Promise<{ ok: true; message: { id: string; text: string } } | { ok: false; error: string }> {
  const user = await staffUser()
  const body = text.trim()
  if (!user) return { ok: false, error: 'Bạn không có quyền gửi tin nhắn.' }
  if (!body || body.length > 4000) return { ok: false, error: 'Nội dung tin nhắn không hợp lệ.' }
  const payload = await getPayloadClient()
  const identity = chatMessageIdentity(clientMessageId, customerID, user.id, 'owner')
  if (!isLocalBackendMode()) {
    return atomicChatSend(customerID, user.id, 'owner', { draftId: clientMessageId, messageId: identity.id ?? chatRecordId('staff-chat', customerID, user.id, randomUUID()), text: body, quoteCode })
  }
  return serializeChatSend(customerID, async () => {
    const existing = await existingChatMessage(payload, user, identity)
    if (existing) return { ok: true, message: { id: existing.id, text: existing.text } }
    const conversation = await conversationForCustomer(payload, user, customerID)
    if (!conversation) return { ok: false, error: 'Không tìm thấy cuộc trò chuyện.' }
    let quote: string | undefined
    if (quoteCode) {
      const quotes = await payload.find({ collection: 'quotes', where: { code: { equals: quoteCode } }, limit: 1, depth: 0, user, overrideAccess: false })
      quote = quotes.docs[0]?.id
    }
    await payload.update({
      collection: 'conversations',
      id: conversation.id,
      data: { takeover: true, lastMessageAt: new Date().toISOString() },
      depth: 0,
      user,
      overrideAccess: false,
    })
    const message = await payload.create({
      collection: 'messages',
      data: { conversation: conversation.id, customer: customerID, sender: 'owner', text: body, quote, ...identity },
      context: { trustedSender: 'owner' },
      depth: 0,
      user,
      overrideAccess: false,
    })
    return { ok: true, message: { id: String(message.id), text: message.text } }
  })
}

export async function updateStaffConversation(customerID: string, patch: { takeover?: boolean; note?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await staffUser()
  if (!user) return { ok: false, error: 'Bạn không có quyền cập nhật hội thoại.' }
  const payload = await getPayloadClient()
  const conversation = await conversationForCustomer(payload, user, customerID)
  if (!conversation) return { ok: false, error: 'Không tìm thấy cuộc trò chuyện.' }
  await payload.update({
    collection: 'conversations',
    id: conversation.id,
    data: {
      ...(typeof patch.takeover === 'boolean' ? { takeover: patch.takeover, handoff: patch.takeover ? conversation.handoff : false } : {}),
      ...(patch.note !== undefined ? { internalNote: patch.note.trim().slice(0, 2000) } : {}),
    },
    depth: 0,
    user,
    overrideAccess: false,
  })
  if (patch.takeover === false) {
    await payload.create({
      collection: 'messages',
      data: {
        conversation: conversation.id,
        customer: customerID,
        sender: 'assistant',
        text: 'Trợ lý AI tiếp tục hỗ trợ bạn ạ. Bạn cần gì thêm cứ nhắn Studio nhé.',
      },
      context: { trustedSender: 'assistant' },
      depth: 0,
      user,
      overrideAccess: false,
    })
  }
  return { ok: true }
}

export async function markStaffConversationRead(customerID: string): Promise<{ ok: true } | { ok: false }> {
  const user = await staffUser()
  if (!user) return { ok: false }
  const payload = await getPayloadClient()
  const conversation = await conversationForCustomer(payload, user, customerID)
  if (!conversation) return { ok: false }
  const unread = await payload.find({
    collection: 'messages',
    where: { and: [{ customer: { equals: customerID } }, { sender: { equals: 'client' } }, { or: [{ readAt: { exists: false } }, { readAt: { equals: null } }] }] },
    limit: 100,
    depth: 0,
    user,
    overrideAccess: false,
  })
  for (const message of unread.docs) {
    await payload.update({
      collection: 'messages',
      id: message.id,
      data: { readAt: new Date().toISOString() },
      depth: 0,
      user,
      overrideAccess: false,
    })
  }
  return { ok: true }
}
