import type { LevelDef, NodeId, Profile, Span } from '../sim/types'
import { minutesLabel, timeOfDay } from '../composables/clock'
import { at } from './time'

export const NIGHT_ID = 'night-shift'
/** The highest night the picker goes to */
export const LAST_NIGHT = 999

const [START, END, RATE] = [at(20), at(30), 3]
const BREAKABLE: NodeId[] = ['X1', 'old-town', 'bus-1', 'X2', 'new-town', 'bus-2']
const TEMPERS = [
  { name: 'Calm', strikes: 2, waves: 1 },
  { name: 'Busy', strikes: 3, waves: 2 },
  { name: 'Rough', strikes: 5, waves: 3 },
] as const

/** Evenly spread numbers from 0 to 1 that only depend on the seed */
function dice(seed: number) {
  let a = Math.imul(seed, 0x9E3779B1)
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** The first nights get rougher one after another; after that anything goes */
function temperOf(night: number, roll: () => number) {
  const drawn = Math.floor(roll() * 3)
  return TEMPERS[night <= 2 ? 0 : night <= 4 ? 1 : drawn]!
}

/** Everything that happens in a night follows from its number, so it can be played again and compared */
export function nightShift(night: number): LevelDef {
  const roll = dice(night)
  const temper = temperOf(night, roll)
  /** A quarter of an hour between two times */
  const between = (from: number, to: number) => from + Math.round(roll() * (to - from) / 15) * 15
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!

  // The crew blocks the way round, so it never comes while a box can leak
  const crewFirst = roll() < 0.5
  const highWater = temper.waves * 90 + 30
  const crewTime = between(75, 120)
  const crewFrom = crewFirst ? between(at(20, 45), at(21, 30)) : between(at(27, 15), at(29, 15) - crewTime)
  const crew: Span = [crewFrom, crewFrom + crewTime]
  const tideFrom = crewFirst ? between(crew[1] + 30, at(29) - highWater) : between(at(20, 45), crew[0] - 45 - highWater)
  const tide: Span = [tideFrom, tideFrom + highWater]
  const first = roll() < 0.5 ? ['X1', 'X2'] : ['X2', 'X1']
  const leaks = Array.from({ length: temper.waves }, (_, i) => ({ minute: tide[0] + 15 + i * 90 + roll() * 15, box: first[i % 2]! }))

  const stormTime = 60 + temper.strikes * 45
  const stormFrom = between(at(21), at(29, 15) - stormTime)
  const storm: Span = [stormFrom, stormFrom + stormTime]
  const strikes = Array.from({ length: temper.strikes }, (_, i) => ({ minute: storm[0] + 10 + (i + roll() * 0.6) * (stormTime - 15) / temper.strikes, node: pick(BREAKABLE) }))

  const town = (): Profile => [[START, pick([35, 40, 45])], [between(at(21, 45), at(22, 45)), 30], [between(at(23, 30), at(24, 30)), 20], [between(at(28, 30), at(29, 15)), pick([30, 35, 40])]]
  const ferryFrom = between(at(21), at(24))
  const ferryTime = between(75, 120)

  return {
    id: NIGHT_ID,
    number: 14,
    title: 'Night Shift',
    tagline: 'A new night for every number, with everything you have learned, for a score',
    prepare: 'open-ring',
    night: { number: night, temper: temper.name },
    briefing: [
      `From ${timeOfDay(START)} to ${timeOfDay(END)} the whole coast is yours. Tonight a storm passes between ${timeOfDay(storm[0])} and ${timeOfDay(storm[1])}, the water is high from ${timeOfDay(tide[0])} to ${timeOfDay(tide[1])}, and a crew needs its cable dead at ${timeOfDay(crew[0])}, for ${minutesLabel(crewTime)}.`,
      'Every Ah that reaches a customer is a point. A finished job and a repaired box give 40, a trip costs 10. The night always goes the same way for the same number, so you can come back for more.',
    ],
    clock: { start: START, end: END, rate: RATE },
    storm: { during: storm, at: strikes.map(s => s.minute), orders: [strikes.map(s => s.node)] },
    waves: { during: tide, at: leaks.map(l => Math.round((l.minute - START) / RATE * 10) / 10), orders: [leaks.map(l => l.box)], fills: 0.3 },
    objectives: [
      { kind: 'supply', load: 'hospital' },
      { kind: 'supply', load: 'old-town' },
      { kind: 'supply', load: 'new-town' },
      { kind: 'supply', load: 'pumps' },
      { kind: 'jobs', load: 'ferry' },
      { kind: 'repair' },
    ],
    hints: [
      'Keep S2 or S3 open while the storm is here. A branch then takes out one breaker instead of both, and that is one trip instead of two.',
      'A box is leaking? Close the ring first, then open the breaker and the switch beside the box and turn J1 to the other side. The pump station does the rest, and you repair it.',
      'One breaker takes 100 A. When it has to carry the whole coast on a busy evening, let the battery bank supply and have the ferry wait.',
    ],
    size: { wide: [12, 7.4], tall: [6, 13.3] },
    nodes: [
      { id: 'intake', kind: 'source', label: 'Intake', capacity: 200, at: { wide: [0.95, 3.7], tall: [3, 0.7] } },
      { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [2.9, 3.7], tall: [3, 2] } },
      { id: 'X1', kind: 'box', label: 'Box X1', at: { wide: [2.9, 0.95], tall: [1.08, 3.75] } },
      { id: 'old-town', kind: 'load', label: 'Old Town', icon: 'i-lucide-house', demand: 40, profile: town(), at: { wide: [6.9, 0.95], tall: [1.08, 6.3] } },
      { id: 'bus-1', kind: 'bus', label: 'A', at: { wide: [8.6, 0.95], tall: [1.08, 7.7] } },
      { id: 'pumps', kind: 'load', label: 'Pump station', icon: 'i-lucide-waves-arrow-down', demand: 10, pumps: true, at: { wide: [10.9, 0.95], tall: [1.08, 9.3] } },
      { id: 'works', kind: 'earth', label: 'Cable crew', during: crew, at: { wide: [10.9, 3.7], tall: [3, 12.55] } },
      { id: 'bus-2', kind: 'bus', label: 'B', at: { wide: [8.6, 6.45], tall: [4.92, 9.1] } },
      { id: 'new-town', kind: 'load', label: 'New Town', icon: 'i-lucide-building-2', demand: 40, profile: town(), at: { wide: [6.9, 6.45], tall: [4.92, 6.3] } },
      { id: 'X2', kind: 'box', label: 'Box X2', at: { wide: [2.9, 6.45], tall: [4.92, 3.75] } },
      { id: 'J1', kind: 'selector', label: 'J1', common: 'hospital-feed', ports: ['old-side', 'new-side'], portLabels: ['Old Town', 'New Town'], initial: 0, at: { wide: [6.9, 3.7], tall: [3, 6.3] } },
      { id: 'hospital', kind: 'load', label: 'Hospital', icon: 'i-lucide-hospital', demand: 20, battery: 15, at: { wide: [4.95, 3.7], tall: [3, 4.6] } },
      { id: 'bank', kind: 'store', label: 'Battery bank', capacity: 40, initial: 20, charging: 20, supply: 20, at: { wide: [8.6, 2.25], tall: [3, 7.7] } },
      { id: 'ferry', kind: 'load', label: 'Ferry', icon: 'i-lucide-ship', demand: 30, jobs: [{ from: ferryFrom, to: ferryFrom + ferryTime + 150, minutes: ferryTime }], at: { wide: [8.6, 3.7], tall: [3, 11.1] } },
    ],
    lines: [
      { id: 'main', from: 'intake', to: 'hub', capacity: 200 },
      { id: 'QA', from: 'hub', to: 'X1', capacity: 125, tone: 'blue', device: { kind: 'breaker', label: 'QA', rating: 100, closed: true }, via: { tall: [[1.08, 2]] }, deviceAt: { tall: 0.72 } },
      { id: 'S1', from: 'X1', to: 'old-town', capacity: 125, device: { kind: 'switch', label: 'S1', closed: true } },
      { id: 'old-spur', from: 'old-town', to: 'bus-1', capacity: 125 },
      { id: 'pump-spur', from: 'bus-1', to: 'pumps', capacity: 125 },
      { id: 'S2', from: 'pumps', to: 'works', capacity: 125, device: { kind: 'switch', label: 'S2', closed: true }, via: { tall: [[1.08, 12.55]] }, deviceAt: { tall: 0.38 } },
      { id: 'S3', from: 'bus-2', to: 'works', capacity: 125, device: { kind: 'switch', label: 'S3', closed: false }, via: { wide: [[10.9, 6.45]], tall: [[4.92, 12.55]] }, deviceAt: { wide: 0.78, tall: 0.45 } },
      { id: 'new-spur', from: 'new-town', to: 'bus-2', capacity: 125 },
      { id: 'S4', from: 'X2', to: 'new-town', capacity: 125, device: { kind: 'switch', label: 'S4', closed: true } },
      { id: 'QB', from: 'hub', to: 'X2', capacity: 125, tone: 'violet', device: { kind: 'breaker', label: 'QB', rating: 100, closed: true }, via: { tall: [[4.92, 2]] }, deviceAt: { tall: 0.72 } },
      { id: 'old-side', from: 'old-town', to: 'J1', capacity: 63 },
      { id: 'new-side', from: 'new-town', to: 'J1', capacity: 63 },
      { id: 'hospital-feed', from: 'J1', to: 'hospital', capacity: 63 },
      { id: 'bank-feed', from: 'bus-1', to: 'bank', capacity: 63 },
      { id: 'S5', from: 'bus-2', to: 'ferry', capacity: 63, device: { kind: 'switch', label: 'S5', closed: false }, via: { tall: [[3, 9.1]] }, deviceAt: { tall: 0.7 } },
    ],
    hold: 2,
    par: 0,
    // One to spare: a branch can fall just when the ring is closed for a repair
    allowedTrips: temper.strikes + 1,
  }
}
