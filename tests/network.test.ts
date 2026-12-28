import { describe, expect, it } from 'vitest'
import { recordLoads, type LoadSegment } from '../src/composables/loadHistory'
import { apply, coversNeeds, createState, step, timeOf } from '../src/sim/engine'
import { traceFeeds } from '../src/sim/feed'
import { solve } from '../src/sim/network'
import type { DeviceDef, LevelDef, LineDef, NodeDef, SimEvent, SimState } from '../src/sim/types'

const at = { wide: [0, 0], tall: [0, 0] } as const

function level(nodes: NodeDef[], lines: LineDef[], extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 't', number: 0, title: '', tagline: '', briefing: [], lesson: { title: '', text: '' }, objectives: [], hints: [],
    size: { wide: [1, 1], tall: [1, 1] }, nodes, lines, hold: 9999, par: 0, allowedTrips: 0, ...extra,
  }
}
const source = (id: string, capacity = 1000): NodeDef => ({ id, kind: 'source', label: id, capacity, at })
const bus = (id: string): NodeDef => ({ id, kind: 'bus', label: id, at })
const load = (id: string, demand: number, battery?: number): NodeDef => ({ id, kind: 'load', label: id, icon: '', demand, battery, at })
const earth = (id: string): NodeDef => ({ id, kind: 'earth', label: id, at })
const line = (id: string, from: string, to: string, capacity = 1000, device?: DeviceDef): LineDef => ({ id, from, to, capacity, device })
const breaker = (rating: number, closed = true): DeviceDef => ({ kind: 'breaker', label: '', rating, closed })
const fuse = (rating: number | null): DeviceDef => ({ kind: 'fuse', label: '', rating })

function run(l: LevelDef, s: SimState, seconds: number) {
  const events: SimEvent[] = []
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    step(l, s)
    events.push(...s.events.splice(0))
  }
  return events
}

describe('currents', () => {
  it('adds up loads behind one cable and conserves current', () => {
    const l = level([source('g'), bus('b'), load('x', 30), load('y', 12)], [line('m', 'g', 'b'), line('x', 'b', 'x'), line('y', 'y', 'b')])
    const f = solve(l, createState(l))
    expect(f.lines).toEqual({ m: 42, x: 30, y: -12 })
    expect(f.sources.g).toBe(42)
  })

  it('shares current between parallel paths by their length', () => {
    const l = level([source('g'), bus('b'), load('x', 30)], [line('direct', 'g', 'x'), line('a', 'g', 'b'), line('b', 'b', 'x')])
    const f = solve(l, createState(l))
    expect(f.lines.direct).toBeCloseTo(20, 3)
    expect(f.lines.a).toBeCloseTo(10, 3)
    expect(f.lines.b).toBeCloseTo(10, 3)
  })

  it('shares a load between two sources', () => {
    const l = level([source('g'), source('h'), load('x', 50)], [line('a', 'g', 'x'), line('b', 'h', 'x')])
    const f = solve(l, createState(l))
    expect(f.sources).toEqual({ g: 25, h: 25 })
  })

  it('leaves an unconnected part dead', () => {
    const l = level([source('g'), load('x', 30)], [line('m', 'g', 'x', 1000, { kind: 'switch', label: '', closed: false })])
    const s = createState(l)
    expect(s.loads.x!.supplied).toBe(false)
    expect(s.lines.m!.hot).toEqual([true, false])
    apply(l, s, { type: 'toggle', line: 'm' })
    expect(s.loads.x!.supplied).toBe(true)
    expect(s.lines.m!.flow).toBe(30)
  })

  it('needs the junctions at both ends to point at the same cable', () => {
    const l = level([
      source('g'), load('x', 10),
      { id: 'j', kind: 'selector', label: '', common: 'm', ports: ['p', 'q'], portLabels: ['p', 'q'], initial: 0, at },
      { id: 'k', kind: 'selector', label: '', common: 'o', ports: ['p', 'q'], portLabels: ['p', 'q'], initial: 1, at },
    ], [line('m', 'g', 'j'), line('p', 'j', 'k'), line('q', 'j', 'k'), line('o', 'k', 'x')])
    const s = createState(l)
    expect(s.loads.x!.supplied).toBe(false)
    apply(l, s, { type: 'select', node: 'j', position: 1 })
    expect(s.loads.x!.supplied).toBe(true)
    expect(s.lines.p!.flow).toBe(0)
    expect(s.lines.p!.hot).toEqual([false, false])
    expect(apply(l, s, { type: 'select', node: 'j', position: 2 }).ok).toBe(false)
  })
})

describe('overload', () => {
  const fused = (rating: number, demand: number, capacity = 1000) =>
    level([source('g'), load('x', demand)], [line('m', 'g', 'x', capacity, fuse(rating))])

  it('holds a fuse at its exact rating', () => {
    const l = fused(20, 20)
    const s = createState(l)
    expect(run(l, s, 120).some(e => e.type === 'blow')).toBe(false)
  })

  it('blows a fuse faster the further it is over', () => {
    const time = (demand: number) => {
      const l = fused(20, demand)
      const s = createState(l)
      while (!s.devices.m!.blown) step(l, s)
      return timeOf(s)
    }
    expect(time(40)).toBeLessThan(time(24))
    expect(time(24)).toBeGreaterThan(3)
  })

  it('trips a breaker, which goes off before it goes on again', () => {
    const l = level([source('g'), load('x', 60)], [line('m', 'g', 'x', 1000, breaker(30))])
    const s = createState(l)
    expect(run(l, s, 5)).toContainEqual({ type: 'trip', line: 'm', cause: 'overload' })
    expect(s.devices.m).toMatchObject({ tripped: true, closed: false })
    apply(l, s, { type: 'toggle', line: 'm' })
    expect(s.devices.m).toMatchObject({ tripped: false, closed: false })
    apply(l, s, { type: 'toggle', line: 'm' })
    expect(s.loads.x!.supplied).toBe(true)
  })

  it('smokes, burns and then breaks an unprotected cable, in that order', () => {
    const l = fused(100, 90, 60)
    const s = createState(l)
    const types = run(l, s, 30).map(e => e.type).filter(t => ['smoke', 'fire', 'burnt', 'lost'].includes(t))
    expect(types).toEqual(['smoke', 'fire', 'burnt', 'lost'])
    expect(s.loss).toEqual({ kind: 'burnt', line: 'm' })
  })

  it('leaves a cable at its capacity unharmed', () => {
    const l = fused(100, 60, 60)
    const s = createState(l)
    run(l, s, 120)
    expect(s.lines.m!.damage).toBe(0)
  })

  it('trips and resets an overloaded source', () => {
    const l = level([source('g', 50), load('x', 100)], [line('m', 'g', 'x')])
    const s = createState(l)
    expect(run(l, s, 5)).toContainEqual({ type: 'source-trip', node: 'g' })
    expect(s.loads.x!.supplied).toBe(false)
    expect(apply(l, s, { type: 'reset-source', node: 'g' }).ok).toBe(true)
    expect(s.loads.x!.supplied).toBe(true)
  })
})

describe('shorts', () => {
  it('opens only the smallest protection upstream', () => {
    const l = level([source('g'), bus('b'), load('x', 10), earth('e')],
      [line('m', 'g', 'b', 1000, breaker(100)), line('x', 'b', 'x', 1000, breaker(20)), line('e', 'b', 'e', 1000, fuse(50))])
    const s = createState(l)
    expect(s.devices.e).toMatchObject({ blown: true })
    expect(s.devices.m!.closed).toBe(true)
    expect(s.loads.x!.supplied).toBe(true)
  })

  it('picks the protection nearest the fault among equals', () => {
    const l = level([source('g'), bus('b'), earth('e')], [line('m', 'g', 'b', 1000, breaker(50)), line('e', 'b', 'e', 1000, breaker(50))])
    expect(createState(l).devices).toMatchObject({ m: { closed: true }, e: { tripped: true } })
  })

  it('clears a fault that is fed from two sides', () => {
    const l = level([source('g'), bus('a'), bus('b'), earth('e')],
      [line('a', 'g', 'a', 1000, breaker(50)), line('b', 'g', 'b', 1000, breaker(50)), line('c', 'a', 'e'), line('d', 'b', 'e')])
    expect(createState(l).devices).toMatchObject({ a: { tripped: true }, b: { tripped: true } })
  })

  it('takes out the source when nothing protects the path', () => {
    const l = level([source('g'), earth('e')], [line('m', 'g', 'e')])
    expect(createState(l).sources.g!.tripped).toBe(true)
  })

  it('trips again when closed onto the same fault', () => {
    const l = level([source('g'), earth('e')], [line('m', 'g', 'e', 1000, breaker(50, false))])
    const s = createState(l)
    for (const trips of [1, 2]) {
      apply(l, s, { type: 'toggle', line: 'm' })
      expect(s.trips).toBe(trips)
      apply(l, s, { type: 'toggle', line: 'm' })
    }
  })
})

describe('batteries and fuses', () => {
  it('loses once a backup battery is empty', () => {
    const l = level([source('g'), load('x', 10, 3)], [line('m', 'g', 'x', 1000, breaker(50, false))])
    const s = createState(l)
    run(l, s, 2.9)
    expect(s.status).toBe('running')
    run(l, s, 0.2)
    expect(s.loss).toEqual({ kind: 'battery', load: 'x' })
    expect(apply(l, s, { type: 'toggle', line: 'm' }).ok).toBe(false)
  })

  it('returns a good fuse to stock and throws away a blown one', () => {
    const l = level([source('g'), load('x', 40)], [line('m', 'g', 'x', 1000, fuse(null))], { fuseStock: [20, 50] })
    const s = createState(l)
    apply(l, s, { type: 'fuse', line: 'm', rating: 50 })
    apply(l, s, { type: 'fuse', line: 'm', rating: 20 })
    expect(s.stock).toEqual([50])
    run(l, s, 5)
    expect(s.devices.m!.blown).toBe(true)
    apply(l, s, { type: 'fuse', line: 'm', rating: 50 })
    expect(s.stock).toEqual([])
    expect(apply(l, s, { type: 'fuse', line: 'm', rating: 20 }).ok).toBe(false)
  })

  it('matches fuses to needs, each used once', () => {
    const needs = [{ min: 60, max: 80 }, { min: 55, max: 63 }]
    expect(coversNeeds([63, 80], needs)).toBe(true)
    expect(coversNeeds([63, 63], needs)).toBe(true)
    expect(coversNeeds([80, 100], needs)).toBe(false)
  })
})

describe('feeds', () => {
  const fed: LevelDef = level(
    [source('g'), bus('m'), bus('a'), bus('b'), load('x', 30), load('y', 10)],
    [line('main', 'g', 'm'), { ...line('fa', 'm', 'a', 1000, breaker(500)), tone: 'blue' }, { ...line('fb', 'm', 'b'), tone: 'violet' }, line('ax', 'a', 'x'), line('by', 'b', 'y')],
  )

  it('hands the colour of a feeder on to everything behind it', () => {
    const { lines, nodes } = traceFeeds(fed, createState(fed))
    expect(lines.main).toEqual([undefined, undefined])
    expect(lines.ax).toEqual(['blue', 'blue'])
    expect(nodes.get('y')).toBe('violet')
  })

  it('stops at an open device', () => {
    const s = createState(fed)
    apply(fed, s, { type: 'toggle', line: 'fa' })
    const { lines, nodes } = traceFeeds(fed, s)
    expect(lines.fa).toEqual(['blue', 'blue'])
    expect(nodes.has('x')).toBe(false)
    expect(lines.ax).toEqual([undefined, undefined])
  })

  it('colours a cable up to a junction that points elsewhere', () => {
    const l: LevelDef = level(
      [source('g'), { id: 'j', kind: 'selector', label: 'J', common: 'out', ports: ['p', 'q'], portLabels: ['P', 'Q'], initial: 0, at }, load('x', 10)],
      [{ ...line('p', 'g', 'j'), tone: 'blue' }, { ...line('q', 'g', 'j'), tone: 'violet' }, line('out', 'j', 'x')],
    )
    const { lines, nodes } = traceFeeds(l, createState(l))
    expect(lines.q).toEqual(['violet', 'violet'])
    expect(nodes.get('x')).toBe('blue')
  })

  it('works without a state, for the previews', () => {
    expect(traceFeeds(fed).lines.ax).toEqual(['blue', 'blue'])
  })
})

describe('load history', () => {
  it('starts a new stretch only when the load changes', () => {
    const l = level([source('g'), load('x', 30)], [line('m', 'g', 'x', 1000, breaker(40))])
    const s = createState(l)
    const history: LoadSegment[] = []
    recordLoads(history, l, s)
    apply(l, s, { type: 'toggle', line: 'm' })
    apply(l, s, { type: 'toggle', line: 'm' })
    recordLoads(history, l, s)
    run(l, s, 2)
    recordLoads(history, l, s)
    expect(history).toEqual([{ line: 'm', amps: 30, ratio: 0.75, start: 0 }])
    apply(l, s, { type: 'toggle', line: 'm' })
    recordLoads(history, l, s)
    expect(history).toEqual([{ line: 'm', amps: 30, ratio: 0.75, start: 0, end: 2 }])
  })
})
