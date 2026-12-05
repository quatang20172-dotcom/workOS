type Row = Record<string, unknown>
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}
const scalar = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value)
function pick(value: unknown, fields: string[]): Row {
  const row = object(value)
  return Object.fromEntries(fields.filter(key => row[key] !== undefined && scalar(row[key])).map(key => [key, row[key]]))
}
function list(value: unknown, fields: string[]) { return Array.isArray(value) ? value.map(row => pick(row, fields)) : [] }
const common = ['id', 'createdAt', 'updatedAt']
// Explicit projections: never serialize raw profile/order/brand documents or signed URLs.
export function exportProfile(row: Row) {
  return { legalConsent: pick(row.legalConsent, ['version', 'acceptedAt', 'terms', 'dataProcessing']), ...pick(row, [...common, 'name', 'email', 'businessName', 'phone', 'industry', 'taxId', 'goal7Days', 'preferredChannel']), notificationPreferences: pick(row.notificationPreferences, ['draft', 'payment', 'marketing']) }
}
export function exportOrder(row: Row) {
  return pick(row, [...common, 'code', 'brand', 'brief', 'status', 'jobState', 'total', 'paid', 'version', 'includedRevisions', 'usedRevisions', 'extraRevisions', 'dueAt', 'completedAt'])
}
export function exportQuote(row: Row) {
  return { ...pick(row, [...common, 'code', 'brand', 'brief', 'status', 'total', 'subtotal', 'depositAmount', 'rush', 'includedRevisions', 'expiresAt', 'rejectionReason']), options: list(row.options, ['code', 'label', 'price']) }
}
export function exportCredit(row: Row) { return pick(row, [...common, 'amount', 'text']) }
export function exportBrand(row: Row) {
  const voice = object(row.voice)
  return {
    ...pick(row, [...common, 'name', 'status', 'industry', 'market', 'archived', 'isDefault']),
    logos: list(row.logos, ['media', 'variant', 'onDark']), colors: list(row.colors, ['name', 'hex', 'role']),
    fonts: list(row.fonts, ['family', 'usage', 'fallback']), rules: list(row.rules, ['kind', 'text']),
    references: list(row.references, ['media', 'url', 'note']),
    voice: { ...pick(voice, ['tone', 'audience']), doWords: list(voice.doWords, ['text']), avoidWords: list(voice.avoidWords, ['text']), samplePhrases: list(voice.samplePhrases, ['text']) },
  }
}
