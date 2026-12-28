import { describe, expect, it } from 'vitest'
import { hotMap, surgesOf } from '../src/composables/surge'
import { firstLight } from '../src/levels/first-light'
import { apply, createState } from '../src/sim/engine'
import type { Action } from '../src/sim/types'

const scale = { ux: 80, uy: 70 }

describe('surgesOf', () => {
  it('fills the grid outwards from the breaker that closed', () => {
    const s = createState(firstLight)
    const route: Action[] = [...['J1', 'J2', 'J3'].map(node => ({ type: 'select', node, position: 1 }) as const), ...['south', 'ferry-feed'].map(line => ({ type: 'toggle', line }) as const)]
    for (const a of route) apply(firstLight, s, a)
    const before = hotMap(s)
    apply(firstLight, s, { type: 'toggle', line: 'main' })
    const { lines, nodes } = surgesOf(firstLight, 'wide', scale, before, hotMap(s))
    expect(lines.main![0]).toBeUndefined()
    expect(lines.main![1]).toMatchObject({ delay: 0, reverse: false })
    expect(nodes.J1).toBeGreaterThan(0)
    expect(lines.south![0]!.delay).toBeCloseTo(nodes.J1!)
    expect(lines.south![1]!.delay).toBeGreaterThan(lines.south![0]!.delay)
    expect(nodes.lighthouse).toBeGreaterThan(nodes.quay!)
    expect(Math.max(...Object.values(nodes))).toBeLessThan(1.5)
  })

  it('has nothing to show when nothing turned live', () => {
    const hot = hotMap(createState(firstLight))
    expect(surgesOf(firstLight, 'wide', scale, hot, hot).lines).toEqual({})
  })
})
