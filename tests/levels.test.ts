import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/levels'
import { byTheClock } from '../src/levels/by-the-clock'
import { coldStart } from '../src/levels/cold-start'
import { deepFreeze } from '../src/levels/deep-freeze'
import { eveningPeak } from '../src/levels/evening-peak'
import { firstLight } from '../src/levels/first-light'
import { firstToTrip } from '../src/levels/first-to-trip'
import { islandMode } from '../src/levels/island-mode'
import { looseContact } from '../src/levels/loose-contact'
import { nightProgram } from '../src/levels/night-program'
import { saltStorm } from '../src/levels/salt-storm'
import { shortSupply } from '../src/levels/short-supply'
import { twoHands } from '../src/levels/two-hands'
import { wetFeet } from '../src/levels/wet-feet'
import { at } from '../src/levels/time'
import { minuteOf } from '../src/sim/clock'
import { capacityOf } from '../src/sim/cooling'
import { apply, createState, forecast, grade, leakingBox, looseJoints, objectiveMet, overloaded, step, timeOf, wavesOver } from '../src/sim/engine'
import type { Action, LevelDef, SimState, StoreMode } from '../src/sim/types'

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
    for (const b of [...l.leak?.boxes ?? [], ...l.waves?.orders.flat() ?? []]) expect(nodes.has(b)).toBe(true)
    for (const order of l.waves?.orders ?? []) expect(order.length).toBe(l.waves!.at.length)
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
      if (firstLight.objectives.every(o => objectiveMet(firstLight, s, o))) wins++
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

const mode = (node: string, mode: StoreMode): Action => ({ type: 'mode', node, mode })
const program = (line: string, from: number): Action => ({ type: 'program', line, from })
/** Lets the shift run until the clock shows this time */
const until = (l: LevelDef, s: SimState, hours: number, minutes = 0) => wait(l, s, () => minuteOf(l, s) >= hours * 60 + minutes)

describe('By the Clock', () => {
  const l = byTheClock
  const morning = (s: SimState) => {
    until(l, s, 6, 14)
    act(l, s, toggle('S3'))
    until(l, s, 6, 46)
    act(l, s, toggle('S2'))
    until(l, s, 7, 15)
  }
  const isolate = [toggle('tie'), toggle('QB'), toggle('S1')]

  it('is won by keeping every appointment', () => {
    const s = createState(l)
    morning(s)
    act(l, s, ...isolate)
    until(l, s, 7, 25)
    act(l, s, toggle('S4'))
    until(l, s, 7, 46)
    act(l, s, toggle('S1'), toggle('QB'), toggle('tie'), toggle('S4'))
    wait(l, s, 60)
    expect(s.status).toBe('won')
    expect(minuteOf(l, s)).toBe(8 * 60 + 10)
    expect(grade(l, s).lamps).toBe(3)
  })

  it('trips when ferry and crane get power together', () => {
    const s = createState(l)
    act(l, s, toggle('S3'), toggle('S2'))
    wait(l, s, () => s.trips > 0)
    expect(s.devices.QA!.tripped).toBe(true)
    expect(minuteOf(l, s)).toBeGreaterThan(6 * 60 + 30)
  })

  it('shorts on a crew that finds its cable live', () => {
    const s = createState(l)
    morning(s)
    until(l, s, 7, 21)
    expect(s.events).toContainEqual({ type: 'short', node: 'works' })
    expect(s.devices.QB!.tripped).toBe(true)
  })

  it('lets power through the work site once the crew is gone', () => {
    const s = createState(l)
    expect(s.loads.radar!.supplied).toBe(true)
  })

  it('cannot carry the second ferry and the cold store on one feeder', () => {
    const s = createState(l)
    morning(s)
    act(l, s, ...isolate)
    wait(l, s, () => s.trips > 0)
    expect(s.devices.QA!.tripped).toBe(true)
  })

  it('is lost as soon as a job no longer fits', () => {
    const s = createState(l)
    wait(l, s, 100)
    expect(s.loss).toEqual({ kind: 'missed', load: 'ferry' })
    expect(minuteOf(l, s)).toBeCloseTo(6 * 60 + 25, 0)
  })
})

describe('Evening Peak', () => {
  const l = eveningPeak
  const evening = (s: SimState, charge: [number, number], supply: [number, number]) => {
    act(l, s, select('J1', 1))
    until(l, s, ...charge)
    act(l, s, mode('bank', 'charge'))
    until(l, s, 18, 14)
    act(l, s, mode('bank', 'rest'))
    until(l, s, ...supply)
    act(l, s, mode('bank', 'supply'))
    wait(l, s, 200)
  }

  it('is won by filling the bank early and using it late', () => {
    const s = createState(l)
    evening(s, [16, 5], [18, 58])
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it.each([
    ['charging starts too late', [17, 45], [18, 58]],
    ['the bank is used too early', [16, 5], [18, 15]],
  ] as const)('trips when %s', (_, charge, supply) => {
    const s = createState(l)
    evening(s, [...charge], [...supply])
    expect(s.trips).toBeGreaterThan(0)
  })

  it('overloads feeder A when the cinema stays there', () => {
    const s = createState(l)
    until(l, s, 20)
    expect(s.devices.QA!.tripped).toBe(true)
  })

  it('overloads feeder B when it keeps charging', () => {
    const s = createState(l)
    act(l, s, select('J1', 1))
    until(l, s, 17)
    act(l, s, mode('bank', 'charge'))
    until(l, s, 19)
    expect(s.devices.QB!.tripped).toBe(true)
  })
})

describe('Cold Start', () => {
  const l = coldStart
  const startWithBank = (s: SimState, line: string) => {
    act(l, s, mode('bank', 'charge'))
    wait(l, s, () => s.stores.bank!.charge >= 3.6)
    wait(l, s, 3)
    act(l, s, mode('bank', 'supply'), toggle(line))
    wait(l, s, 4)
  }

  it.each([['S2', 'S3', 'S4'], ['S2', 'S4', 'S3']])('is won with the help of the bank: %s, %s, %s', (...order) => {
    const s = createState(l)
    act(l, s, toggle('main'), toggle('S1'))
    for (const line of order) startWithBank(s, line)
    act(l, s, mode('bank', 'rest'))
    wait(l, s, 20)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('has no room left for the waterworks once other motors run', () => {
    const s = createState(l)
    act(l, s, toggle('main'), toggle('S1'))
    startWithBank(s, 'S3')
    startWithBank(s, 'S2')
    expect(s.devices.main!.tripped).toBe(true)
  })

  it('trips on the waterworks without the bank', () => {
    const s = createState(l)
    act(l, s, toggle('main'), toggle('S2'))
    wait(l, s, 4)
    expect(s.devices.main!.tripped).toBe(true)
  })

  it('trips on two motors at once, even with the bank', () => {
    const s = createState(l)
    act(l, s, toggle('main'), mode('bank', 'supply'), toggle('S2'), toggle('S3'))
    wait(l, s, 4)
    expect(s.devices.main!.tripped).toBe(true)
  })
})

describe('Night Program', () => {
  const l = nightProgram
  const plan = (s: SimState, ...hours: number[]) => act(l, s, ...['T1', 'T2', 'T3', 'T4'].map((t, i) => program(t, hours[i]! * 60)))

  it('is won by a plan that fits', () => {
    const s = createState(l)
    plan(s, 25.25, 22, 26, 24)
    wait(l, s, 200)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('gives two lamps to a plan that is done late', () => {
    const s = createState(l)
    plan(s, 25.5, 22, 26.5, 24)
    wait(l, s, 200)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(2)
  })

  it('trips when ferry and buses miss the wind', () => {
    const s = createState(l)
    plan(s, 22.5, 25, 23, 26)
    wait(l, s, 200)
    expect(s.devices.main!.tripped).toBe(true)
    expect(s.loss?.kind).toBe('missed')
  })

  it('refuses a start outside the hours, in the past, or by hand', () => {
    const s = createState(l)
    expect(apply(l, s, program('T1', 27 * 60)).ok).toBe(false)
    expect(apply(l, s, toggle('T1')).ok).toBe(false)
    until(l, s, 23)
    expect(apply(l, s, program('T4', 22.5 * 60)).ok).toBe(false)
    expect(apply(l, s, program('T1', 25 * 60))).toMatchObject({ ok: false, reason: expect.stringContaining('started') })
  })

  it('forecasts what then really happens', () => {
    const s = createState(l)
    plan(s, 25.25, 22, 26, 24)
    const ahead = forecast(l, structuredClone(s), ['main', 'QA', 'QB'])
    expect(Math.max(...ahead.map(x => x.ratio))).toBeLessThanOrEqual(1)
    for (const hour of [22.6, 24.5, 26.5, 28.4, 29]) {
      until(l, s, hour)
      const amps = ahead.find(x => x.line === 'main' && x.start <= timeOf(s) && timeOf(s) < x.end!)!.amps
      expect(Math.round(s.lines.main!.flow)).toBe(amps)
    }
  })
})

describe('First to Trip', () => {
  const l = firstToTrip
  const FUSES = ['feeder-a', 'feeder-b', 'hospital-feed', 'harbour-feed', 'station-feed', 'old-feed']
  const fit = (s: SimState, ...ratings: number[]) => act(l, s, ...FUSES.map((line, i) => fuse(line, ratings[i]!)))
  /** Fits the smallest fuse that will do, two seconds after each branch */
  const mend = (s: SimState) => {
    while (s.status === 'running') {
      wait(l, s, () => FUSES.some(line => s.devices[line]!.blown))
      if (s.status !== 'running') return
      wait(l, s, 2)
      for (const line of FUSES.filter(x => s.devices[x]!.blown)) {
        const { min, max } = l.fuseNeeds![FUSES.indexOf(line)]!
        const rating = s.stock.find(r => r >= min && r <= max)
        if (!rating) return
        act(l, s, fuse(line, rating))
      }
    }
  }

  it.each([0, 1, 2, 3])('is won with one fuse per branch, storm %i', (seed) => {
    const s = createState(l, seed)
    fit(s, 80, 63, 32, 40, 50, 20)
    mend(s)
    expect(s.status).toBe('won')
    expect(s.trips).toBe(3)
    expect(grade(l, s).lamps).toBe(3)
  })

  it('blows street and feeder together when they are the same size', () => {
    const s = createState(l, 1)
    fit(s, 80, 63, 32, 40, 63, 20)
    wait(l, s, () => s.trips > 0)
    expect(s.devices['station-feed']!.blown && s.devices['feeder-b']!.blown).toBe(true)
    expect(s.devices['feeder-a']!.blown || s.devices.main!.tripped).toBe(false)
  })

  it('takes out only the street with a smaller fuse there', () => {
    const s = createState(l, 1)
    fit(s, 80, 63, 32, 40, 50, 20)
    wait(l, s, () => s.trips > 0)
    expect(FUSES.filter(x => s.devices[x]!.blown)).toEqual(['station-feed'])
    expect(s.loads['old-town']!.supplied).toBe(true)
  })
})

describe('trainings', () => {
  it('has a training for every shift that names one', () => {
    for (const x of LEVELS) if (x.prepare) expect(LEVELS.find(y => y.id === x.prepare)?.training, x.id).toBeDefined()
  })
})

describe('Deep Freeze', () => {
  const l = deepFreeze
  const mode = (m: StoreMode): Action => ({ type: 'mode', node: 'cold-store', mode: m })
  const cool = (cooling: 0 | 1 | 2): Action => ({ type: 'cool', line: 'C1', cooling })
  const until = (s: SimState, hour: number) => wait(l, s, () => minuteOf(l, s) >= hour * 60)
  const start = (s: SimState) => {
    until(s, 16.2)
    act(l, s, select('J1', 0), mode('charge'))
    until(s, 17.4)
    act(l, s, mode('rest'))
  }

  it('is won by cooling only while the load is there', () => {
    const s = createState(l)
    start(s)
    until(s, 18.25)
    act(l, s, cool(2))
    until(s, 19.25)
    act(l, s, cool(0))
    until(s, 19.8)
    act(l, s, mode('charge'))
    until(s, 20.3)
    act(l, s, mode('rest'), select('J1', 1))
    until(s, 20.5)
    act(l, s, cool(2))
    until(s, 21.75)
    act(l, s, cool(0))
    wait(l, s, 200)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('freezes J1 when the cooling stays on after the evening peak', () => {
    const s = createState(l)
    start(s)
    until(s, 18.25)
    act(l, s, cool(2))
    until(s, 19.8)
    expect(apply(l, s, select('J1', 1))).toMatchObject({ ok: false, reason: expect.stringContaining('Frozen') })
    act(l, s, cool(0))
    until(s, 20.4)
    act(l, s, select('J1', 1))
  })

  it('burns the old cable without cooling, or once the coolant is gone', () => {
    const s = createState(l)
    start(s)
    wait(l, s, 200)
    expect(s.loss).toEqual({ kind: 'burnt', line: 'C1' })

    const dry = createState(l)
    act(l, dry, select('J1', 0), cool(2))
    until(dry, 18)
    expect(dry.stores['cold-store']!.charge).toBe(0)
    expect(capacityOf(l, dry, 'C1')).toBe(40)
  })

  it('has no room for the cold store until J1 is turned', () => {
    const s = createState(l)
    act(l, s, mode('charge'))
    wait(l, s, 30)
    expect(s.devices.QB!.tripped).toBe(true)
  })

  it('forecasts when the tank runs dry', () => {
    const s = createState(l)
    act(l, s, select('J1', 0), cool(2))
    const limits = forecast(l, structuredClone(s), ['C1']).filter(x => x.amps === 35).map(x => x.ratio.toFixed(2))
    expect(limits.slice(0, 2)).toEqual(['0.58', '0.88'])
  })
})

describe('Loose Contact', () => {
  const l = looseContact
  const test = (on: boolean): Action => ({ type: 'test', node: 'bank', on })
  const repair = (node: string): Action => ({ type: 'repair', node })
  const [town, clinic, harbour] = [0, 1, 2] as const
  const around: Record<string, [string, string]> = { K1: ['QA', 'S1'], K2: ['S2', 'S3'], K3: ['S4', 'S5'], K4: ['S6', 'QB'] }
  const arcs = (s: SimState, breaker: string) => !!s.devices[breaker]!.arc

  /** Loads a feeder until it is heard or proven silent, then takes the load off again */
  function probe(s: SimState, at: number, breaker: string) {
    act(l, s, select('J1', at), test(true))
    wait(l, s, 2.1)
    const heard = arcs(s, breaker)
    act(l, s, test(false))
    return heard
  }

  /** Cuts a joint out of the closed ring, so nobody notices */
  function fix(s: SimState, joint: string) {
    const open = s.devices.S3!.closed ? 'S4' : 'S3'
    act(l, s, toggle(open), ...around[joint]!.map(toggle))
    expect(Object.values(s.loads).every(x => x.supplied)).toBe(true)
    act(l, s, repair(joint), ...around[joint]!.map(toggle), toggle(open))
    wait(l, s, 3)
  }

  it.each([0, 1, 2, 3])('is won by testing section by section, seed %i', (seed) => {
    const s = createState(l, seed)
    wait(l, s, 5)
    expect(s.events.some(e => e.type === 'arcing')).toBe(false)
    const found: string[] = []
    const search = (breaker: string, near: number, first: string, second: string) => {
      while (found.length < 2 && probe(s, clinic, breaker)) {
        const joint = probe(s, near, breaker) ? first : second
        found.push(joint)
        fix(s, joint)
      }
    }
    search('QA', town, 'K1', 'K2')
    act(l, s, toggle('S4'), toggle('S3'))
    search('QB', harbour, 'K4', 'K3')
    expect(found.sort()).toEqual([...looseJoints(l, seed)].sort())
    wait(l, s, 10)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('trips the guard when the arc goes on', () => {
    const s = createState(l, 1)
    act(l, s, select('J1', town), test(true))
    wait(l, s, () => arcs(s, 'QA'))
    expect(timeOf(s)).toBeCloseTo(1.5)
    expect(arcs(s, 'QB')).toBe(false)
    wait(l, s, () => s.trips > 0)
    expect(timeOf(s)).toBeCloseTo(5.4)
    expect(s.events).toContainEqual({ type: 'trip', line: 'QA', cause: 'arc' })
  })

  it('never calls a loose joint sound', () => {
    for (let seed = 0; seed < 4; seed++) {
      for (const at of [town, clinic, harbour]) {
        const s = createState(l, seed)
        act(l, s, select('J1', at), test(true))
        wait(l, s, 30)
        for (const joint of looseJoints(l, seed)) expect(s.joints[joint]!.sound).toBe(false)
      }
    }
  })

  it('is lost once there are more loose joints than clamps', () => {
    const s = createState(l, 0)
    expect(apply(l, s, repair('K1')).ok).toBe(false)
    act(l, s, toggle('S4'), toggle('QA'), toggle('S1'), repair('K1'))
    expect(s).toMatchObject({ wasted: 1, clamps: 2, status: 'running' })
    act(l, s, toggle('S1'), toggle('QA'), toggle('S4'), toggle('S5'), repair('K3'))
    expect(s.loss).toEqual({ kind: 'clamps' })
  })

  it('tells the breaker that feeds the arc from the other one', () => {
    const s = createState(l, 0)
    act(l, s, toggle('S6'), toggle('S4'), select('J1', harbour), test(true))
    wait(l, s, 2)
    expect(arcs(s, 'QA')).toBe(true)
    expect(arcs(s, 'QB')).toBe(false)
  })
})

describe('Salt Storm', () => {
  const l = saltStorm
  const hose = (node: string): Action => ({ type: 'hose', node })
  const repair = (node: string): Action => ({ type: 'repair', node })
  const around: Record<string, [string, string]> = { X1: ['QA', 'S1'], X2: ['QB', 'S2'], X3: ['QC', 'S3'] }
  const cut = (s: SimState, box: string) => act(l, s, ...around[box]!.map(toggle))
  /** Cuts off every box right after its wave */
  function weather(s: SimState) {
    for (const box of wavesOver(l, s.seed)) {
      wait(l, s, () => s.boxes[box]!.leaking)
      wait(l, s, 1.5)
      cut(s, box)
    }
  }
  /** Pumps, repairs and reconnects, with some time for the hand */
  function fix(s: SimState, box: string) {
    act(l, s, hose(box))
    wait(l, s, () => s.boxes[box]!.water <= 0.1)
    wait(l, s, 5)
    act(l, s, repair(box), ...around[box]!.map(toggle))
  }

  it.each([0, 1, 2])('is won with the pump first and the darkest customer next, seed %i', (seed) => {
    const s = createState(l, seed)
    weather(s)
    act(l, s, select('JR', 0), toggle('QR'))
    fix(s, 'X1')
    act(l, s, select('JR', 1))
    fix(s, 'X3')
    fix(s, 'X2')
    wait(l, s, 10)
    expect(s.status).toBe('won')
    expect(grade(l, s).lamps).toBe(3)
  })

  it('pumps nothing while the pump station is dark', () => {
    const s = createState(l)
    weather(s)
    act(l, s, select('JR', 1), toggle('QR'), hose('X1'))
    const { water } = s.boxes.X1!
    wait(l, s, 5)
    expect(s.boxes.X1!.water).toBeGreaterThan(water)
    expect(apply(l, s, repair('X1'))).toMatchObject({ ok: false, reason: expect.stringContaining('no power') })
  })

  it('pumps only the box with the hose', () => {
    const s = createState(l)
    weather(s)
    act(l, s, select('JR', 0), toggle('QR'), hose('X2'))
    const { X1, X2 } = JSON.parse(JSON.stringify(s.boxes)) as SimState['boxes']
    wait(l, s, 3)
    expect(s.boxes.X2!.water).toBeLessThan(X2!.water)
    expect(s.boxes.X1!.water).toBeGreaterThan(X1!.water)
    expect(apply(l, s, repair('X1'))).toMatchObject({ ok: false, reason: expect.stringContaining('hose') })
  })

  it('feeds the short from the generator through a switch left closed', () => {
    const s = createState(l)
    act(l, s, select('JR', 1), toggle('QR'))
    wait(l, s, () => s.trips > 1)
    expect(s.devices.QB!.tripped && s.devices.QR!.tripped).toBe(true)
  })

  it('is not won before the last wave', () => {
    const s = createState(l)
    wait(l, s, 5)
    cut(s, 'X2')
    fix(s, 'X2')
    expect(l.objectives.every(o => objectiveMet(l, s, o))).toBe(false)
  })

  it('is lost to the hospital battery by waiting', () => {
    const s = createState(l)
    wait(l, s, 200)
    expect(s.loss).toEqual({ kind: 'battery', load: 'hospital' })
  })

  it('floods a box that waits for the hose too long', () => {
    const s = createState(l)
    weather(s)
    act(l, s, select('JR', 1), toggle('QR'), hose('X1'))
    wait(l, s, 25)
    act(l, s, select('JR', 2))
    wait(l, s, 25)
    act(l, s, select('JR', 1))
    wait(l, s, 60)
    expect(s.loss).toMatchObject({ kind: 'flood' })
  })
})

describe('Island Mode', () => {
  const l = islandMode
  const mode = (node: string, mode: StoreMode): Action => ({ type: 'mode', node, mode })
  const until = (s: SimState, minute: number) => wait(l, s, () => minuteOf(l, s) >= minute)
  const plan = (s: SimState, ...moves: [minute: number, ...actions: Action[]][]) => {
    for (const [minute, ...actions] of moves) {
      until(s, minute)
      act(l, s, ...actions)
    }
  }
  const [ferry, ice] = [toggle('S1'), toggle('S2')]

  it('is won with three lamps by following the wind', () => {
    const s = createState(l)
    plan(s,
      [at(22), mode('bank', 'charge')],
      [at(23), mode('bank', 'supply')],
      [at(24), mode('bank', 'rest')],
      [at(24, 30), mode('bank', 'charge')],
      [at(25), ferry],
      [at(26), mode('bank', 'supply')],
      [at(26, 15), mode('bank', 'rest'), ferry, ice],
      [at(26, 30), mode('bank', 'supply'), ice],
      [at(27, 45), mode('bank', 'charge'), ice],
      [at(28, 30), mode('bank', 'rest')],
      [at(28, 45), mode('bank', 'supply')])
    until(s, at(30))
    expect(s.status).toBe('won')
    expect(s.strayed).toBe(0)
    expect(grade(l, s).lamps).toBe(3)
  })

  it('collapses when nobody makes up for the mainland', () => {
    const s = createState(l)
    until(s, at(30))
    expect(s.loss).toEqual({ kind: 'frequency', low: true })
  })

  it('runs away when the wind has nowhere to go', () => {
    const s = createState(l)
    plan(s, [at(22), mode('bank', 'charge')], [at(23), mode('bank', 'supply')], [at(24), mode('bank', 'rest')])
    until(s, at(30))
    expect(s.loss).toEqual({ kind: 'frequency', low: false })
  })

  it('is held at 50 Hz by the mainland, and slows down without it', () => {
    const s = createState(l)
    until(s, at(22, 59))
    expect(s.hz).toBe(50)
    until(s, at(23, 15))
    expect(s.hz).toBeLessThan(50)
    expect(s.led).toBe(false)
  })

  it('gives up the clean lamp once the frequency has left its band', () => {
    const s = createState(l)
    until(s, at(23, 30))
    expect(s.strayed).toBeGreaterThan(0)
    expect(grade(l, s).clean).toBe(false)
  })

  it('forecasts the frequency it then really gets', () => {
    const s = createState(l)
    until(s, at(23, 9))
    const track: [number, number][] = []
    forecast(l, JSON.parse(JSON.stringify(s)), ['QW'], c => track.push([minuteOf(l, c), c.hz]))
    until(s, at(23, 30))
    const ahead = track.find(([minute]) => minute >= minuteOf(l, s))!
    expect(Math.abs(ahead[1] - s.hz)).toBeLessThan(0.1)
  })

  it('burns fuel only while the generator runs, and cannot fill it', () => {
    const s = createState(l)
    until(s, at(23))
    act(l, s, mode('diesel', 'supply'))
    until(s, at(23, 20))
    expect(s.stores.diesel!.charge).toBeCloseTo(30, 0)
    expect(apply(l, s, mode('diesel', 'charge')).ok).toBe(false)
  })
})
