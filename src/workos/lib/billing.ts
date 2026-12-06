import type { SalesTerms } from './modules'

export type SalesInvoice = { id: string; workspace: string; customer: string; shopName: string; period: string; termsVersion: string; monthly: number; conversations: number; includedConversations: number; extraConversations: number; extraAmount: number; leads: number; leadAmount: number; total: number; status: 'issued' | 'paid'; reference: string; createdAt: string; createdBy: string; paidAt?: string }
export type AgentCreditClosing = { id: string; period: string; runs: number; tokens: number; estimatedCredits: number; confirmedCredits: number; unknownRuns: number; remoteUsd?: number; services: { service: string; runs: number; tokens: number; estimatedCredits: number; confirmedCredits: number; remoteUsd?: number; unknown: number }[]; closedBy: string; closedAt: string }

export const periodOf = (iso: string) => iso.slice(0, 7)
/** Only months that have fully ended can be billed or closed, so later activity cannot change a settled figure. */
export function isClosedPeriod(period: string, now = new Date()) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && period < now.toISOString().slice(0, 7)
}
/** Monthly fee + conversations beyond the included amount + a fee per lead received in the month. */
export function salesInvoiceAmount(terms: Pick<SalesTerms, 'monthly' | 'includedConversations' | 'extraPerConversation' | 'leadFee'>, usage: { conversations: number; leads: number }) {
  const extraConversations = Math.max(0, usage.conversations - terms.includedConversations)
  const extraAmount = extraConversations * terms.extraPerConversation
  const leadAmount = usage.leads * terms.leadFee
  return { extraConversations, extraAmount, leadAmount, total: terms.monthly + extraAmount + leadAmount }
}
