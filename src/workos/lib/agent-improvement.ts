export type AgentSignal = { id: string; run: string; agent: string; version?: string; kind: 'revision' | 'rejection' | 'qa' | 'rating' | 'usage'; reason: string; score?: number; costUsd?: number; durationMs?: number; createdAt: string }
export type GoldenCase = { id: string; input: string; rubric: string; sourceSignal?: string }
export type ImprovementProposal = { id: string; status: 'proposed' | 'approved' | 'rejected'; lesson: string; instructions: string; sourceSignals: string[]; createdAt: string; reviewedBy?: string }
export type EvalResult = { id: string; version: string; suite: string; scores: { caseId: string; score: number; reason: string }[]; score: number; costCapUsd: number; createdAt: string }
export type AgentVersion = { id: string; version: number; instructions: string; lessons: string[]; createdAt: string; evalScore?: number; proposal?: string }
export type ImprovementState = { revision: number; threshold: number; current: string; versions: AgentVersion[]; proposals: ImprovementProposal[]; cases: GoldenCase[]; evals: EvalResult[]; signals: AgentSignal[]; history: { version: string; actor: string; at: string; action: 'publish' | 'rollback' }[] }
