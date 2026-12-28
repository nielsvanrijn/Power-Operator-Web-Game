import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/levels'
import { coldStart } from '../src/levels/cold-start'
import { eveningPeak } from '../src/levels/evening-peak'
import { demandOf } from '../src/sim/clock'
import { apply, createState, step } from '../src/sim/engine'
import { spreadOf } from '../src/sim/spread'
import type { LevelDef, SimState } from '../src/sim/types'

const amps = (level: LevelDef, state: SimState, side: 'from' | 'to', id: string) =>
  spreadOf(level, state).filter(s => s[side] === id).reduce((n, s) => n + s.amps, 0)

describe('energy spread', () => {
  it.each(LEVELS.map(l => [l.title, l] as const))('%s: every customer gets exactly what it draws', (_, l) => {
    const s = createState(l)
    for (const x of l.lines) if (x.device && 'closed' in x.device && !x.device.closed) apply(l, s, { type: 'toggle', line: x.id })
    for (let i = 0; i < 20 && s.status === 'running'; i++) {
      step(l, s)
      for (const n of l.nodes) {
        if (n.kind === 'load' && s.loads[n.id]!.supplied) expect(amps(l, s, 'to', n.id)).toBeCloseTo(demandOf(l, s, n), 3)
      }
    }
  })

  it('gives the sun to the feeder it is on, and follows a bank that charges', () => {
    const s = createState(eveningPeak)
    apply(eveningPeak, s, { type: 'mode', node: 'bank', mode: 'charge' })
    step(eveningPeak, s)
    expect(amps(eveningPeak, s, 'from', 'solar')).toBeCloseTo(25, 3)
    expect(amps(eveningPeak, s, 'to', 'bank')).toBeCloseTo(30, 3)
    expect(spreadOf(eveningPeak, s).some(x => x.from === 'solar' && x.to === 'hospital')).toBe(false)
  })

  it('counts a bank that supplies as an origin', () => {
    const s = createState(coldStart)
    for (const line of ['main', 'S1', 'S2']) apply(coldStart, s, { type: 'toggle', line })
    apply(coldStart, s, { type: 'mode', node: 'bank', mode: 'supply' })
    step(coldStart, s)
    expect(amps(coldStart, s, 'from', 'bank')).toBeCloseTo(45, 3)
    expect(amps(coldStart, s, 'from', 'gen')).toBeCloseTo(125, 3)
  })
})
