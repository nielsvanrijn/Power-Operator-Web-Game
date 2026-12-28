import { conducts, joined, passes } from './network'
import type { LevelDef, LineDef, LineId, NodeId, SimState, Tone } from './types'

export interface Feeds {
  /** Per line the feeder behind each end, up to its device; undefined ahead of the first feeder */
  lines: Record<LineId, [Tone | undefined, Tone | undefined]>
  nodes: Map<NodeId, Tone | undefined>
}

/** Which feeder supplies what, walking outwards from the sources; without a state every line counts as closed */
export function traceFeeds(level: LevelDef, state?: SimState): Feeds {
  const carries = (l: LineDef) => !state || conducts(level, state, l.id)
  const nodes = new Map<NodeId, Tone | undefined>()
  const walk = (queue: NodeId[]) => {
    queue.forEach(id => nodes.set(id, undefined))
    for (const id of queue) {
      for (const l of level.lines) {
        if ((l.from !== id && l.to !== id) || !carries(l)) continue
        const other = l.from === id ? l.to : l.from
        if (nodes.has(other)) continue
        nodes.set(other, l.tone ?? nodes.get(id))
        queue.push(other)
      }
    }
  }
  walk(level.nodes.filter(n => n.kind === 'source' && !state?.sources[n.id]!.tripped).map(n => n.id))
  for (const n of level.nodes) if (n.kind === 'flywheel' && !nodes.has(n.id)) walk([n.id])
  const lines = Object.fromEntries(level.lines.map((l) => {
    const end = (node: NodeId) => l.tone ?? (!state || joined(level, state, l.id, node) ? nodes.get(node) : undefined)
    if (state && !carries(l)) {
      const [from, to] = [end(l.from), end(l.to)]
      // A junction that points elsewhere leaves the cable live over its whole length
      return [l.id, passes(state, l.id) ? [from ?? to, to ?? from] : [from, to]]
    }
    const upstream = (state?.lines[l.id]!.flow ?? 1) < 0 ? l.to : l.from
    const tone = l.tone ?? nodes.get(upstream) ?? nodes.get(upstream === l.to ? l.from : l.to)
    return [l.id, [tone, tone]]
  })) as Feeds['lines']
  return { lines, nodes }
}
