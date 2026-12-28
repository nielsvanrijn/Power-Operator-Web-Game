import type { LevelDef, LineId, NodeId, SimState } from './types'
import { conducts } from './network'

/** Amps from which a loose contact arcs */
export const ARCS_FROM = 40
/** Seconds of that load before the arc is there; shorter than a test, so silence means something */
export const ARC_AFTER = 1.5
export const TEST_TIME = 2
/** Seconds of arcing after which the guard of a breaker opens it */
export const GUARD_TIME = 4

/** Load through a joint; what comes in on one side leaves on the other */
export const loadOf = (level: LevelDef, state: SimState, joint: NodeId) =>
  Math.max(0, ...level.lines.filter(l => l.from === joint || l.to === joint).map(l => Math.abs(state.lines[l.id]!.flow)))

const isBreaker = (level: LevelDef, id: LineId) => level.lines.find(l => l.id === id)!.device?.kind === 'breaker'

/** Everything a breaker feeds without another breaker in between, which is as far as its arc guard hears */
export function heardBy(level: LevelDef, state: SimState, breaker: LineId): { nodes: Set<NodeId>, lines: Set<LineId> } {
  const lines = new Set<LineId>()
  const nodes = new Set<NodeId>()
  if (!conducts(level, state, breaker)) return { nodes, lines }
  lines.add(breaker)
  nodes.add(level.lines.find(l => l.id === breaker)!.to)
  for (const id of nodes) {
    for (const l of level.lines) {
      if ((l.from !== id && l.to !== id) || isBreaker(level, l.id) || !conducts(level, state, l.id)) continue
      lines.add(l.id)
      nodes.add(l.from === id ? l.to : l.from)
    }
  }
  return { nodes, lines }
}
