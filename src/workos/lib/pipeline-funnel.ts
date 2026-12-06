import { commercialStages, type CommercialStage, type PipelineCard } from './pipeline'

/** Observed visits only: never infer skipped stages from a later current status. */
export function pipelineFunnel(cards: PipelineCard[], service = '', since = 0) {
  const cohort = cards.filter(c => (!service || c.service === service) && c.createdAt !== null && c.createdAt >= since)
  return commercialStages.map((stage, index) => {
    const visited = (card: PipelineCard, s: CommercialStage) => card.stage === s || card.history?.some(h => h.stage === s)
    const reached = cohort.filter(c => visited(c, stage))
    const next = commercialStages[index + 1]
    const converted = next ? reached.filter(c => visited(c, next)).length : null
    const durations = cohort.flatMap(c => (c.history ?? []).flatMap((entry, i, history) => {
      const end = history[i + 1]
      const duration = end ? Date.parse(end.enteredAt) - Date.parse(entry.enteredAt) : NaN
      return !entry.estimated && !end?.estimated && entry.stage === stage && Number.isFinite(duration) && duration >= 0 ? [duration / 3600000] : []
    }))
    return { stage, reached: reached.length, converted, conversion: converted !== null && reached.length ? converted / reached.length : null,
      averageHours: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null, samples: durations.length }
  })
}
