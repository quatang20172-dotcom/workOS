import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { ReviewRound } from './review-round-policy'

export const acceptanceTimeZone = 'Asia/Ho_Chi_Minh'
export const acceptanceHashPattern = /^[a-f0-9]{64}$/
const acceptanceDecision = z.enum(['approved', 'approved_with_changes'])
const acceptanceSnapshot = z.object({
  schemaVersion: z.literal(1),
  nonce: z.string().uuid(),
  orderId: z.string(),
  orderCode: z.string(),
  roundId: z.string(),
  roundNumber: z.number().int().positive(),
  decision: acceptanceDecision,
  studio: z.object({ name: z.string(), taxId: z.string().nullable() }).strict(),
  customer: z.object({ name: z.string(), brand: z.string(), accountId: z.string() }).strict(),
  approver: z.discriminatedUnion('source', [
    z.object({ source: z.literal('account') }).strict(),
    z.object({ source: z.literal('review_link'), nonce: z.string() }).strict(),
  ]),
  approvedAt: z.string().datetime(),
  timeZone: z.literal(acceptanceTimeZone),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  note: z.string(),
  scope: z.string(),
  deliverables: z.array(z.object({ filename: z.string(), kind: z.enum(['preview', 'original']), version: z.number().int().positive() }).strict()),
}).strict()

export type AcceptanceSnapshot = z.infer<typeof acceptanceSnapshot>
export type AcceptanceDocument = { snapshot: Omit<AcceptanceSnapshot, 'nonce' | 'orderId' | 'roundId'>; hash: string }
type RoundEvidence = { id?: unknown; order?: unknown; stage?: unknown; version?: unknown; status?: unknown; decidedBy?: unknown; acceptance?: unknown; acceptanceHash?: unknown }

export function isAcceptanceDecision(decision: string): decision is z.infer<typeof acceptanceDecision> {
  return decision === 'approved' || decision === 'approved_with_changes'
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function acceptanceHash(snapshot: AcceptanceSnapshot): string {
  return createHash('sha256').update(canonicalJson(snapshot), 'utf8').digest('hex')
}

export function acceptsCurrentRound(order: { id: string; version: number; status: string; jobState: string }, round: ReviewRound) {
  return round.stage === 'client' && round.status === 'pending' && String(round.order) === String(order.id) &&
    round.version === order.version && order.status === 'active' && order.jobState === 'client_review'
}

export function finalizedAcceptance(round: RoundEvidence): { snapshot: AcceptanceSnapshot; hash: string } | null {
  if (round.stage !== 'client' || typeof round.status !== 'string' || !isAcceptanceDecision(round.status) ||
    typeof round.acceptanceHash !== 'string' || !acceptanceHashPattern.test(round.acceptanceHash)) return null
  const parsed = acceptanceSnapshot.safeParse(round.acceptance)
  if (!parsed.success) return null
  const snapshot = parsed.data
  if (snapshot.roundId !== round.id || snapshot.orderId !== round.order || snapshot.roundNumber !== round.version ||
    snapshot.customer.accountId !== round.decidedBy || snapshot.decision !== round.status ||
    acceptanceHash(snapshot) !== round.acceptanceHash) return null
  return { snapshot, hash: round.acceptanceHash }
}

export function acceptanceDocument(record: NonNullable<ReturnType<typeof finalizedAcceptance>>): AcceptanceDocument {
  const { nonce, orderId, roundId, ...snapshot } = record.snapshot
  return { snapshot, hash: record.hash }
}
