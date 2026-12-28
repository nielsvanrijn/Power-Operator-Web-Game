import type { LayoutName, LevelDef, LineId, SimState } from '../sim/types'
import { distance, splitFree, type Scale } from './geometry'

/** Power running into half a cable, up to its device */
export interface Surge {
  /** Seconds before it gets here */
  delay: number
  duration: number
  /** Runs against the drawing direction of the cable */
  reverse: boolean
}
export interface Surges {
  lines: Record<LineId, [Surge | undefined, Surge | undefined]>
  /** Seconds before the power reaches a node */
  nodes: Record<string, number>
}

export type HotMap = Record<LineId, readonly [boolean, boolean]>

/** Px per second; slow enough to follow, fast enough not to wait for */
const SPEED = 1500

export const hotMap = (state: SimState): HotMap => Object.fromEntries(Object.entries(state.lines).map(([id, l]) => [id, [l.hot[0], l.hot[1]]]))

/** How newly live cables fill up, each from the point where the power reaches it first */
export function surgesOf(level: LevelDef, layout: LayoutName, scale: Scale, before: HotMap, now: HotMap): Surges {
  const reach = new Map<string, number>()
  const halves = level.lines.flatMap((l) => {
    const split = splitFree(level, l, layout, scale, l.deviceAt?.[layout])
    return ([0, 1] as const).map((half) => {
      const path = half ? split.after : split.before
      const time = path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0) / SPEED
      const [node, device] = [`node:${half ? l.to : l.from}`, `line:${l.id}`]
      return { line: l.id, half, time, node, start: half ? device : node, end: half ? node : device }
    })
  })
  for (const n of level.nodes) if (n.kind === 'source' || n.kind === 'flywheel') reach.set(`node:${n.id}`, 0)
  for (const h of halves) {
    if (!before[h.line]?.[h.half]) continue
    reach.set(h.start, 0)
    reach.set(h.end, 0)
  }
  const fresh = halves.filter(h => now[h.line]![h.half] && !before[h.line]?.[h.half])
  for (let changed = true; changed;) {
    changed = false
    for (const h of fresh) {
      for (const [a, b] of [[h.start, h.end], [h.end, h.start]] as const) {
        const at = (reach.get(a) ?? Infinity) + h.time
        if (at >= (reach.get(b) ?? Infinity)) continue
        reach.set(b, at)
        changed = true
      }
    }
  }
  const lines: Surges['lines'] = {}
  for (const h of fresh) {
    const [a, b] = [reach.get(h.start) ?? 0, reach.get(h.end) ?? 0]
    ;(lines[h.line] ??= [undefined, undefined])[h.half] = { delay: Math.min(a, b), duration: h.time, reverse: b < a }
  }
  return { lines, nodes: Object.fromEntries(level.nodes.map(n => [n.id, reach.get(`node:${n.id}`) ?? 0])) }
}
