import { valueAt } from './clock'
import type { LevelDef, SimState } from './types'

/** Points for a finished job or a repaired box, and what a trip costs */
export const BONUS = 40
export const TRIP_COST = 10
/** Share of the most points that earns the third lamp */
const GOAL = 0.96

export interface Score { delivered: number, jobs: number, repairs: number, trips: number, total: number }

export function scoreOf(level: LevelDef, state: SimState): Score {
  const jobs = level.nodes.flatMap(n => n.kind === 'load' ? (n.jobs ?? []).filter((j, i) => state.loads[n.id]!.served[i]! >= j.minutes) : []).length
  const delivered = Math.round(state.delivered)
  return { delivered, jobs, repairs: state.repairs, trips: state.trips, total: Math.max(0, delivered + BONUS * (jobs + state.repairs) - TRIP_COST * state.trips) }
}

/** What a night is worth when nobody is without power for a moment and every branch costs one trip */
export function mostPoints(level: LevelDef): number {
  const { start, end } = level.clock!
  const asked = level.nodes.reduce((sum, n) => {
    if (n.kind !== 'load' || n.bank) return sum
    if (n.jobs) return sum + n.jobs.reduce((s, j) => s + BONUS + n.demand * j.minutes / 60, 0)
    const { profile } = n
    if (!profile) return sum + n.demand * (end - start) / 60
    return sum + profile.reduce((s, [from], i) => s + valueAt(profile, from) * ((profile[i + 1]?.[0] ?? end) - from) / 60, 0)
  }, 0)
  return Math.round(asked) + BONUS * (level.waves?.at.length ?? 0) - TRIP_COST * (level.storm?.at.length ?? 0)
}

export const goalPoints = (level: LevelDef) => Math.floor(mostPoints(level) * GOAL / 10) * 10
