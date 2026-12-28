import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/levels'
import { firstLight } from '../src/levels/first-light'
import { shortSupply } from '../src/levels/short-supply'
import { twoHands } from '../src/levels/two-hands'
import { wetFeet } from '../src/levels/wet-feet'
import { apply, createState, grade, leakingBox, objectiveMet, overloaded, step, timeOf } from '../src/sim/engine'
import type { Action, LevelDef, SimState } from '../src/sim/types'

const toggle = (line: string): Action => ({ type: 'toggle', line })
const select = (node: string, position: number): Action => ({ type: 'select', node, position })
const fuse = (line: string, rating: number | null): Action => ({ type: 'fuse', line, rating })

function act(l: LevelDef, s: SimState, ...actions: Action[]) {
  for (const a of actions) expect(apply(l, s, a), JSON.stringify(a)).toEqual({ ok: true })
}
function wait(l: LevelDef, s: SimState, until: number | (() => boolean)) {
  const end = typeof until === 'number' ? s.tick + Math.round(until * 10) : s.tick + 3000
  while (s.tick < end && s.status === 'running' && !(typeof until === 'function' && until())) step(l, s)
}

describe.each(LEVELS.map(l => [l.title, l] as const))('%s', (_, l) => {
  it('refers only to things that exist', () => {
    const nodes = new Set(l.nodes.map(n => n.id))
    const lines = new Set(l.lines.map(x => x.id))
    expect(nodes.size).toBe(l.nodes.length)
    expect(lines.size).toBe(l.lines.length)
    for (const x of l.lines) expect(nodes.has(x.from) && nodes.has(x.to), x.id).toBe(true)
    for (const n of l.nodes) {
      if (n.kind !== 'selector') continue
      const own = l.lines.filter(x => x.from === n.id || x.to === n.id).map(x => x.id).sort()
      expect([n.common, ...n.ports].sort()).toEqual(own)
    }
    for (const o of l.objectives) if (o.kind === 'supply') expect(nodes.has(o.load)).toBe(true)
    for (const b of l.leak?.boxes ?? []) expect(nodes.has(b)).toBe(true)
  })

  it('draws only straight cable runs, inside the board', () => {
    for (const layout of ['wide', 'tall'] as const) {
      const point = (id: string) => l.nodes.find(n => n.id === id)!.at[layout]
      for (const x of l.lines) {
        const path = [point(x.from), ...(x.via?.[layout] ?? []), point(x.to)]
        path.slice(1).forEach((p, i) => {
          const q = path[i]!
          // The last bit may be hidden behind a plate
          expect(p[0] === q[0] || p[1] === q[1], `${layout} ${x.id}`).toBe(true)
        })
        for (const [px, py] of path) expect(px > 0 && py > 0 && px < l.size[layout][0] && py < l.size[layout][1], `${layout} ${x.id}`).toBe(true)
      }
    }
  })

  it('gives the same result for the same inputs', () => {
    const play = () => {
      const s = createState(l, 1)
      l.lines.filter(x => x.device && x.device.kind !== 'fuse').forEach((x) => {
        apply(l, s, toggle(x.id))
        wait(l, s, 3)
      })
      wait(l, s, 60)
      return JSON.stringify(s)
    }
    expect(play()).toBe(play())
  })

  it('is not won by doing nothing', () => {
    const s = createState(l)
    wait(l, s, 300)
    expect(s.status).not.toBe('won')
  })
})

describe('First Light', () => {
  const route = [select('J1', 1), select('J2', 1), select('J3', 1), toggle('south'), toggle('ferry-feed'), toggle('main')]

  it('is won through the south route', () => {
    const s = createState(firstLight)
    act(firstLight, s, ...route)
    wait(firstLight, s, 10)
    expect(s.status).toBe('won')
    expect(grade(firstLight, s).lamps).toBe(3)
  })

  it('has exactly one arrangement that supplies everyone', () => {
    let wins = 0
    for (let bits = 0; bits < 64; bits++) {
      const s = createState(firstLight)
      route.forEach((a, i) => bits >> i & 1 && apply(firstLight, s, a))
      if (firstLight.objectives.every(o => objectiveMet(s, o))) wins++
    }
    expect(wins).toBe(1)
  })

  it('trips the main breaker on an earthed site', () => {
    const s = createState(firstLight)
    act(firstLight, s, toggle('main'))
    expect(s.devices.main!.tripped).toBe(true)
    expect(s.events).toContainEqual({ type: 'short', node: 'pier' })
  })

  it('is lost when the lighthouse battery runs out', () => {
    const s = createState(firstLight)
    wait(firstLight, s, 100)
    expect(s.loss).toEqual({ kind: 'battery', load: 'lighthouse' })
  })
})

describe('Short Supply', () => {
  const l = shortSupply
  const holders = ['feeder-a', 'feeder-b', 'clinic-feed', 'bakery-feed']
  const right = [63, 80, 32, 20]

  it('is won with the school on A, the cold store on B and fitting fuses', () => {
    const s = createState(l)
    act(l, s, select('J1', 0), select('J2', 1), ...holders.map((h, i) => fuse(h, right[i]!)), toggle('main'))
    wait(l, s, 10)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('has no solution outside the declared fuse needs', () => {
    const ratings = [...new Set(l.fuseStock)]
    const solutions: string[] = []
    for (const j1 of [0, 1]) for (const j2 of [0, 1])
      for (const a of ratings) for (const b of ratings) for (const c of ratings) for (const d of ratings) {
        const s = createState(l)
        const fits = [select('J1', j1), select('J2', j2), ...holders.map((h, i) => fuse(h, [a, b, c, d][i]!)), toggle('main')]
          .every(x => apply(l, s, x).ok)
        if (!fits) continue
        wait(l, s, () => s.trips > 0 || timeOf(s) > 6)
        if (s.status === 'won') solutions.push([j1, j2, a, b, c, d].join(' '))
      }
    expect(solutions).toEqual(['0 1 63 63 32 20', '0 1 63 80 32 20'])
  }, 30_000)

  it('does not accept a fuse larger than its cable, even without overload', () => {
    const s = createState(l)
    act(l, s, select('J1', 0), select('J2', 1), fuse('feeder-a', 63), fuse('feeder-b', 80), fuse('clinic-feed', 63), fuse('bakery-feed', 20), toggle('main'))
    wait(l, s, 60)
    expect(s.status).toBe('running')
  })

  it('burns the feeder behind a fuse that is too large', () => {
    const s = createState(l)
    act(l, s, select('J1', 0), fuse('feeder-a', 100), fuse('clinic-feed', 32), toggle('main'))
    wait(l, s, 60)
    expect(s.loss).toEqual({ kind: 'burnt', line: 'feeder-a' })
  })

  it('is lost when the last fitting fuse blows', () => {
    const s = createState(l)
    for (const _ of [1, 2]) {
      act(l, s, fuse('feeder-a', 100), fuse('clinic-feed', 20))
      if (s.devices.main!.closed === false) act(l, s, toggle('main'))
      wait(l, s, () => s.devices['clinic-feed']!.blown)
      if (s.status === 'running') act(l, s, fuse('feeder-a', null))
    }
    expect(s.loss).toEqual({ kind: 'fuses' })
  })
})

describe('Wet Feet', () => {
  const l = wetFeet
  // Switches around each box, and what restores supply once the box is cut out
  const plan: Record<string, { cut: string[], reroute: string[], restore: string[] }> = {
    X1: { cut: ['QA', 'S1'], reroute: ['S3'], restore: ['QA', 'S1'] },
    X3: { cut: ['QB', 'S4'], reroute: ['S3'], restore: ['QB', 'S4'] },
    X2: { cut: ['QA', 'S2'], reroute: ['QA'], restore: ['S2'] },
  }

  it.each([0, 1, 2])('can be won with seed %i', (seed) => {
    const s = createState(l, seed)
    const box = leakingBox(l, seed)!
    wait(l, s, () => s.trips > 0)
    expect(timeOf(s)).toBeCloseTo(21, 0)
    expect(apply(l, s, { type: 'inspect', node: box })).toEqual({ ok: true })
    expect(apply(l, s, { type: 'repair', node: box }).ok).toBe(false)
    wait(l, s, 10)
    act(l, s, ...plan[box]!.cut.map(toggle), ...plan[box]!.reroute.map(toggle))
    expect(s.loads.pump!.supplied && s.loads.hospital!.supplied).toBe(true)
    wait(l, s, () => s.boxes[box]!.water <= 0.1)
    act(l, s, { type: 'repair', node: box }, ...plan[box]!.restore.map(toggle))
    wait(l, s, 10)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('trips again when the breaker is closed onto the wet box', () => {
    const s = createState(l)
    wait(l, s, () => s.trips > 0)
    act(l, s, toggle('QA'), toggle('QA'))
    expect(s.trips).toBe(2)
  })

  it('refuses to open a live box and to repair a wet one', () => {
    const s = createState(l)
    wait(l, s, 10)
    expect(apply(l, s, { type: 'inspect', node: 'X1' }).ok).toBe(false)
    act(l, s, toggle('QA'), toggle('S1'), { type: 'inspect', node: 'X1' })
    expect(apply(l, s, { type: 'repair', node: 'X1' })).toMatchObject({ ok: false, reason: expect.stringContaining('wet') })
  })

  it('can be found before the first short', () => {
    const s = createState(l)
    wait(l, s, 10)
    act(l, s, toggle('QA'), toggle('S1'), toggle('S3'), { type: 'inspect', node: 'X1' })
    wait(l, s, 5)
    act(l, s, { type: 'repair', node: 'X1' }, toggle('QA'), toggle('S1'))
    wait(l, s, 10)
    expect(s.status).toBe('won')
    expect(s.trips).toBe(0)
  })

  it.each([[0, { kind: 'flood', box: 'X1' }], [1, { kind: 'battery', load: 'hospital' }]])('is lost by waiting, seed %i', (seed, loss) => {
    const s = createState(l, seed)
    wait(l, s, 200)
    expect(s.loss).toEqual(loss)
  })

  it('never reports order while something is overloaded', () => {
    const s = createState(l)
    expect(overloaded(l, s)).toBe(false)
  })
})

describe('Two Hands', () => {
  const l = twoHands
  const start = [select('J1', 0), toggle('Q1'), toggle('Q2')]

  it('is won by joining the halves, one switch at a time', () => {
    const s = createState(l)
    act(l, s, ...start)
    for (const line of ['tie', 'S1', 'S2']) {
      wait(l, s, 2)
      act(l, s, toggle(line))
    }
    wait(l, s, 20)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('has exactly one arrangement that carries everyone', () => {
    const wins: string[] = []
    for (let bits = 0; bits < 64; bits++) {
      const s = createState(l)
      const on = (i: number) => bits >> i & 1
      act(l, s, select('J1', on(0)), ...['Q1', 'Q2', 'tie', 'S1', 'S2'].filter((_, i) => on(i + 1)).map(toggle))
      wait(l, s, 60)
      if (s.status === 'won') wins.push([0, 1, 2, 3, 4, 5].map(on).join(''))
    }
    expect(wins).toEqual(['011111'])
  })

  it('relieves a smoking cable once the tie is closed beside it', () => {
    const s = createState(l)
    act(l, s, ...start, toggle('S1'), toggle('S2'))
    wait(l, s, () => s.events.some(e => e.type === 'smoke'))
    expect(s.events).toContainEqual({ type: 'smoke', line: 'S2' })
    act(l, s, toggle('tie'))
    wait(l, s, 20)
    expect(s.status).toBe('won')
  })

  it('leaves time to close the second switch to the market', () => {
    const s = createState(l)
    act(l, s, ...start, toggle('tie'), toggle('S1'))
    wait(l, s, 100)
    expect(s.loss).toEqual({ kind: 'burnt', line: 'S1' })
    expect(timeOf(s)).toBeGreaterThan(5)
  })

  it('trips a generator that gets the whole town, and recovers', () => {
    const s = createState(l)
    act(l, s, select('J1', 0), toggle('tie'), toggle('S1'), toggle('S2'), toggle('Q1'))
    wait(l, s, () => s.trips > 0)
    expect(s.devices.Q1!.tripped).toBe(true)
    act(l, s, toggle('Q1'), toggle('Q1'), toggle('Q2'))
    const back = timeOf(s)
    wait(l, s, 60)
    expect(s.status).toBe('won')
    expect(timeOf(s) - back).toBeLessThan(12)
  })

  it('is lost when the hospital battery runs out', () => {
    const s = createState(l)
    wait(l, s, 100)
    expect(s.loss).toEqual({ kind: 'battery', load: 'hospital' })
  })
})
