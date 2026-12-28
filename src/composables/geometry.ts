import type { LayoutName, LevelDef, LineDef, Point } from '../sim/types'
import { deviceSize, METER_SIZE, nodeSize } from './parts'

export const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

export function pathOf(level: LevelDef, line: LineDef, layout: LayoutName): Point[] {
  const at = (id: string) => level.nodes.find(n => n.id === id)!.at[layout]
  return [at(line.from), ...(line.via?.[layout] ?? []), at(line.to)]
}

/** Splits a path at `t` (0–1 of its length); the point itself ends the first part and starts the second */
export function splitPath(path: Point[], t: number): { before: Point[], after: Point[], at: Point, vertical: boolean } {
  const total = path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0)
  let left = total * t
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    const d = distance(a, b)
    if (left <= d || i === path.length - 1) {
      const k = d ? Math.min(1, left / d) : 0
      const at: Point = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
      return { before: [...path.slice(0, i), at], after: [at, ...path.slice(i)], at, vertical: a[0] === b[0] }
    }
    left -= d
  }
  return { before: path, after: [], at: path[0]!, vertical: false }
}

/** Direction in which a cable leaves a node, as a unit step */
export function leaves(level: LevelDef, line: LineDef, node: string, layout: LayoutName): Point {
  const path = pathOf(level, line, layout)
  if (line.to === node) path.reverse()
  const [a, b] = [path[0]!, path[1]!]
  return [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
}

/** Px per grid step */
export interface Scale { ux: number, uy: number }

/** Narrowest board that still has room for the wide layout */
export const WIDE_FROM = 840

export function scaleOf(level: LevelDef, layout: LayoutName, width: number, height: number): Scale {
  const [columns, rows] = level.size[layout]
  return layout === 'tall'
    ? { ux: Math.min(90, width / columns), uy: 60 }
    : { ux: Math.min(140, width / columns), uy: Math.min(92, Math.max(58, height / rows)) }
}

/**
 * Splits a cable, in px, at `t` of the stretch that is not covered by the parts at its ends.
 * Fractions of the full length would let parts of a fixed size run into each other on a narrow board.
 */
export function splitFree(level: LevelDef, line: LineDef, layout: LayoutName, { ux, uy }: Scale, t = 0.5) {
  const path = pathOf(level, line, layout).map(([x, y]): Point => [x * ux, y * uy])
  const total = path.slice(1).reduce((sum, p, i) => sum + distance(path[i]!, p), 0)
  const covered = (id: string) => {
    const [w, h] = nodeSize(level.nodes.find(n => n.id === id)!, layout)
    return leaves(level, line, id, layout)[0] ? w / 2 : h / 2
  }
  const [start, end] = [covered(line.from), covered(line.to)]
  return splitPath(path, Math.min(1, Math.max(0, (start + (total - start - end) * t) / total)))
}

export interface PlacedPart { id: string, x: number, y: number, w: number, h: number }

/** Every part of the board with its centre and size in px */
export function placeParts(level: LevelDef, layout: LayoutName, scale: Scale): PlacedPart[] {
  const on = (line: LineDef, id: string, [w, h]: readonly [number, number], t?: number): PlacedPart => {
    const { at: [x, y] } = splitFree(level, line, layout, scale, t)
    return { id, x, y, w, h }
  }
  return [
    ...level.nodes.map((n) => {
      const [w, h] = nodeSize(n, layout)
      return { id: n.id, x: n.at[layout][0] * scale.ux, y: n.at[layout][1] * scale.uy, w, h }
    }),
    ...level.lines.flatMap(l => l.device ? [on(l, l.id, deviceSize(l.device.kind), l.deviceAt?.[layout])] : []),
    ...level.lines.flatMap(l => l.meterAt ? [on(l, `${l.id} meter`, METER_SIZE, l.meterAt[layout])] : []),
  ]
}

/** SVG path with rounded corners, scaled to px */
export function toD(path: Point[], ux: number, uy: number, radius = 8) {
  const px = path.map(([x, y]) => [x * ux, y * uy] as const)
  const f = (n: number) => n.toFixed(1)
  return px.map((p, i) => {
    const before = px[i - 1]
    const after = px[i + 1]
    if (!before) return `M${f(p[0])} ${f(p[1])}`
    if (!after) return `L${f(p[0])} ${f(p[1])}`
    const toward = (q: readonly [number, number]) => {
      const d = distance(p, q)
      const k = d ? Math.min(radius, d / 2) / d : 0
      return `${f(p[0] + (q[0] - p[0]) * k)} ${f(p[1] + (q[1] - p[1]) * k)}`
    }
    return `L${toward(before)}Q${f(p[0])} ${f(p[1])} ${toward(after)}`
  }).join('')
}
