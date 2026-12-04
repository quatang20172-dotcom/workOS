import { personas, type PersonaId } from './catalog'

export type Actor = PersonaId | 'system' | 'owner' | 'client'

const FIXED_ACTORS: readonly Actor[] = ['system', 'owner', 'client']

/** Narrow a server snapshot actor (plain string) to the legacy Actor union. Unknown values fall back to 'system'. */
export function toActor(value: unknown): Actor {
  if (typeof value !== 'string') return 'system'
  if ((FIXED_ACTORS as readonly string[]).includes(value)) return value as Actor
  if (Object.prototype.hasOwnProperty.call(personas, value)) return value as PersonaId
  return 'system'
}

/** Map snapshot order events onto legacy events with a typed actor. */
export function withTypedActors<E extends { actor: unknown }>(events: readonly E[] | undefined): Array<Omit<E, 'actor'> & { actor: Actor }> {
  return (events ?? []).map((event) => ({ ...event, actor: toActor(event.actor) }))
}
