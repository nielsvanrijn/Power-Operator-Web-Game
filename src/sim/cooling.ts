import { rateOf } from './clock'
import type { ChillerDef, Cooling, LevelDef, LineId, SimState } from './types'

/** Per setting: how much more the cable takes, the heat it carries off, and the coolant it uses per minute */
export const COOLING: Record<Cooling, { label: string, limit: number, relief: number, use: number }> = {
  0: { label: 'Off', limit: 1, relief: 0, use: 0 },
  1: { label: 'Low', limit: 1.25, relief: 0.62, use: 0.4 },
  2: { label: 'Full', limit: 1.5, relief: 1.3, use: 1 },
}

export const chillerOf = (level: LevelDef) => level.nodes.find((n): n is ChillerDef => n.kind === 'chiller')

/** The setting that really works on a cable; without coolant a jacket does nothing */
export function coolingOn(level: LevelDef, state: SimState, id: LineId): Cooling {
  const chiller = chillerOf(level)
  return chiller && state.stores[chiller.id]!.charge > 0 ? state.jackets[id]?.cooling ?? 0 : 0
}

/** Amps a cable takes right now */
export function capacityOf(level: LevelDef, state: SimState, id: LineId): number {
  return level.lines.find(l => l.id === id)!.capacity * COOLING[coolingOn(level, state, id)].limit
}

/** Load below which a setting is too cold */
export const icesBelow = (capacity: number, cooling: Cooling) => Math.round(capacity * Math.sqrt(COOLING[cooling].relief))

/** The jacket that can freeze this part */
export function jacketAt(level: LevelDef, part: string) {
  return level.lines.find(l => l.device?.kind === 'cooler' && l.device.ices === part)
}

export function isFrozen(level: LevelDef, state: SimState, part: string): boolean {
  const jacket = jacketAt(level, part)
  return !!jacket && state.jackets[jacket.id]!.frozen
}

/** Coolant used per minute, less what is being made */
export function coolantUse(level: LevelDef, state: SimState): number {
  const chiller = chillerOf(level)
  if (!chiller) return 0
  const used = Object.values(state.jackets).reduce((n, j) => n + COOLING[j.cooling].use, 0)
  return used - (state.feeds[chiller.id]! < 0 ? chiller.makes : 0)
}

/** Seconds until the coolant is gone at this rate */
export function coolantLasts(level: LevelDef, state: SimState): number {
  const chiller = chillerOf(level)
  const use = coolantUse(level, state)
  return chiller && use > 0 ? state.stores[chiller.id]!.charge / use / rateOf(level) : Infinity
}
