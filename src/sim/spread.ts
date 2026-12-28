import { demandOf } from './clock'
import type { LevelDef, NodeId, SimState } from './types'

export interface Share { from: NodeId, to: NodeId, amps: number }

/** Who gets whose power: at every joint the current mixes, and what leaves carries that same mix */
export function spreadOf(level: LevelDef, state: SimState): Share[] {
  const mixes = new Map<NodeId, Map<NodeId, number>>()

  /** Share of each origin in the current that reaches a node, adding up to 1 */
  function mixAt(id: NodeId): Map<NodeId, number> {
    const known = mixes.get(id)
    if (known) return known
    const mix = new Map<NodeId, number>()
    mixes.set(id, mix)
    const own = Math.max(0, state.sources[id]?.output ?? state.feeds[id] ?? 0)
    if (own) mix.set(id, own)
    for (const l of level.lines) {
      const { flow } = state.lines[l.id]!
      if ((flow > 0 ? l.to : l.from) !== id || !flow) continue
      for (const [origin, share] of mixAt(flow > 0 ? l.from : l.to)) mix.set(origin, (mix.get(origin) ?? 0) + share * Math.abs(flow))
    }
    const total = [...mix.values()].reduce((n, v) => n + v, 0)
    for (const [origin, v] of mix) mix.set(origin, v / total)
    return mix
  }

  return level.nodes.flatMap((n) => {
    const amps = n.kind === 'load' && state.loads[n.id]!.supplied ? demandOf(level, state, n) : n.kind === 'store' || n.kind === 'chiller' || n.kind === 'flywheel' ? -state.feeds[n.id]! : 0
    return amps > 0 ? [...mixAt(n.id)].map(([from, share]) => ({ from, to: n.id, amps: share * amps })) : []
  })
}
