export const REVISION_BRIEF_PREFIX = 'WORKOS_REVISION_BRIEF_V1 '
type Comment = { id: string; version: number; assetId?: string; assetLabel?: string; kind?: string; x: number; y: number; region?: unknown; text: string; status?: string; replies?: unknown[] }
export function revisionBrief(code: string, version: number, comments: Comment[]) {
  return { kind: 'revision', code, version, annotations: comments.filter(c => c.version === version && c.status !== 'resolved').map(c => ({ thread: String(c.id), asset: c.assetId, assetLabel: c.assetLabel, version: c.version, shapeType: (c.region as { proof?: { shape?: { tool?: string } } })?.proof?.shape?.tool ?? c.kind ?? 'pin', position: { x: c.x, y: c.y }, region: c.region, text: c.text, replies: c.replies ?? [] })) }
}
export function briefThreadIds(input: string, code: string, version: number): string[] {
  const line = input.split('\n').find(value => value.startsWith(REVISION_BRIEF_PREFIX))
  if (!line) return []
  try {
    const brief = JSON.parse(line.slice(REVISION_BRIEF_PREFIX.length))
    return brief.kind === 'revision' && brief.code === code && brief.version === version && Array.isArray(brief.annotations) ? brief.annotations.map((a: { thread: string }) => a.thread).filter((id: unknown) => typeof id === 'string') : []
  } catch { return [] }
}
