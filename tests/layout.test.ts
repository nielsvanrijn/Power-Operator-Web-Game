import { describe, expect, it } from 'vitest'
import { pathOf, placeParts, scaleOf, WIDE_FROM, type PlacedPart } from '../src/composables/geometry'
import { LEVELS } from '../src/levels'

/** Smallest gap between two parts, so there is always some cable to see */
const GAP = { wide: 18, tall: 10 }
/** The narrowest and lowest board per layout, and a roomy one */
const BOARDS = [['wide', WIDE_FROM, 0], ['wide', 1400, 900], ['tall', 340, 0], ['tall', 800, 0]] as const

const gap = (a: PlacedPart, b: PlacedPart) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2)

describe.each(LEVELS.map(l => [l.title, l] as const))('board of %s', (_, level) => {
  it.each(BOARDS)('keeps parts apart, %s at %i px', (layout, width, height) => {
    const scale = scaleOf(level, layout, width, height)
    const parts = placeParts(level, layout, scale)
    const tight = parts.flatMap((a, i) => parts.slice(i + 1).flatMap((b) => {
      const g = gap(a, b)
      return g < GAP[layout] ? [`${a.id} – ${b.id}: ${g.toFixed(0)}`] : []
    }))
    expect(tight).toEqual([])
  })

  it.each(BOARDS)('keeps parts inside the board, %s at %i px', (layout, width, height) => {
    const { ux, uy } = scaleOf(level, layout, width, height)
    const [columns, rows] = level.size[layout]
    const out = placeParts(level, layout, { ux, uy }).filter(p =>
      p.x - p.w / 2 < 8 || p.y - p.h / 2 < 8 || p.x + p.w / 2 > columns * ux - 8 || p.y + p.h / 2 > rows * uy - 8)
    expect(out.map(p => p.id)).toEqual([])
  })

  it.each(BOARDS)('runs no cable behind a part it does not serve, %s at %i px', (layout, width, height) => {
    const { ux, uy } = scaleOf(level, layout, width, height)
    const parts = placeParts(level, layout, { ux, uy })
    const hidden = level.lines.flatMap((l) => {
      const path = pathOf(level, l, layout).map(([x, y]) => [x * ux, y * uy] as const)
      return path.slice(1).flatMap(([x2, y2], i) => {
        const [x1, y1] = path[i]!
        const run = { id: l.id, x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }
        return parts.filter(p => ![l.from, l.to, l.id, `${l.id} meter`].includes(p.id) && gap(run, p) < 4).map(p => `${l.id} – ${p.id}`)
      })
    })
    expect(hidden).toEqual([])
  })
})
