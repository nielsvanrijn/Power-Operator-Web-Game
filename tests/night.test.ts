import { describe, expect, it } from 'vitest'
import { levelById, pathOf } from '../src/levels'
import { LAST_NIGHT, nightShift } from '../src/levels/night-shift'
import { apply, createState, grade, step } from '../src/sim/engine'
import { BONUS, goalPoints, mostPoints, scoreOf, TRIP_COST } from '../src/sim/score'
import type { LevelDef, SimState, Span } from '../src/sim/types'
import { playNight } from './operator'

const NIGHTS = Array.from({ length: 40 }, (_, i) => nightShift(i + 1))
const crewOf = (l: LevelDef): Span => l.nodes.flatMap(n => n.kind === 'earth' && n.during ? [n.during] : [])[0]!

describe('a generated night', () => {
  it('is the same every time for the same number, and another one for the next', () => {
    expect(nightShift(7)).toEqual(nightShift(7))
    expect(new Set(NIGHTS.map(l => JSON.stringify([l.storm, l.waves, crewOf(l)]))).size).toBe(NIGHTS.length)
  })

  it('starts calm and gets busier', () => {
    expect(NIGHTS.slice(0, 4).map(l => l.night!.temper)).toEqual(['Calm', 'Calm', 'Busy', 'Busy'])
    expect(new Set(NIGHTS.map(l => l.night!.temper)).size).toBe(3)
  })

  it('keeps to what the plan says', () => {
    for (let n = 1; n <= LAST_NIGHT; n++) {
      const l = nightShift(n)
      const { start, end, rate } = l.clock!
      const waves = l.waves!.at.map(t => start + t * rate)
      const inside = (at: number, [from, to]: Span) => at >= from && at <= to
      expect(l.storm!.at.every(m => inside(m, l.storm!.during!)), `strikes of night ${n}`).toBe(true)
      expect(waves.every(m => inside(m, l.waves!.during!)), `waves of night ${n}`).toBe(true)
      const [crew, tide] = [crewOf(l), l.waves!.during!]
      expect(crew[1] <= tide[0] || tide[1] <= crew[0], `crew and high water of night ${n}`).toBe(true)
      for (const span of [crew, tide, l.storm!.during!]) expect(span[0] >= start && span[1] <= end, `times of night ${n}`).toBe(true)
    }
  })

  it('can be won by hand, nearly always with three lamps', () => {
    const played = NIGHTS.map(l => ({ l, s: playNight(l) }))
    expect(played.filter(p => p.s.status !== 'won').map(p => p.l.night!.number)).toEqual([])
    const full = played.filter(p => grade(p.l, p.s).lamps === 3).length
    expect(full / NIGHTS.length).toBeGreaterThan(0.85)
    for (const { l, s } of played) expect(scoreOf(l, s).total).toBeLessThanOrEqual(mostPoints(l))
  })

  it('is lost by doing nothing, and still has a score then', () => {
    for (const l of NIGHTS.slice(0, 10)) {
      const s = createState(l)
      while (s.status === 'running') step(l, s)
      expect(s.status).toBe('lost')
      expect(scoreOf(l, s).total).toBeGreaterThan(0)
      expect(scoreOf(l, s).total).toBeLessThan(goalPoints(l))
    }
  })
})

describe('the score', () => {
  const level = nightShift(1)
  const run = (s: SimState, steps: number) => { for (let i = 0; i < steps; i++) step(level, s) }

  it('gives a point per Ah', () => {
    const s = createState(level)
    run(s, 200)
    // 120 A for 20 s of 3 minutes each
    expect(scoreOf(level, s).delivered).toBeCloseTo(120, -1)
  })

  it('counts nothing for a customer in the dark', () => {
    const [on, off] = [createState(level), createState(level)]
    apply(level, off, { type: 'toggle', line: 'QB' })
    run(on, 100)
    run(off, 100)
    expect(scoreOf(level, off).delivered).toBeLessThan(scoreOf(level, on).delivered)
  })

  it('adds jobs and repairs, and takes trips off', () => {
    const s = createState(level)
    Object.assign(s, { delivered: 100, repairs: 2, trips: 3 })
    expect(scoreOf(level, s).total).toBe(100 + 2 * BONUS - 3 * TRIP_COST)
  })

  it('never goes below zero', () => {
    expect(scoreOf(level, Object.assign(createState(level), { trips: 9 })).total).toBe(0)
  })
})

describe('the address of a night', () => {
  it('leads to that night and back', () => {
    for (const n of [1, 12, LAST_NIGHT]) {
      expect(levelById(`night-shift/${n}`)?.night?.number).toBe(n)
      expect(pathOf(nightShift(n))).toBe(`night-shift/${n}`)
    }
  })

  it('refuses anything else', () => {
    for (const path of ['night-shift/0', `night-shift/${LAST_NIGHT + 1}`, 'night-shift/x', 'first-light/2']) expect(levelById(path)).toBeUndefined()
  })
})
