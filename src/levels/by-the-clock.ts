import type { LevelDef } from '../sim/types'
import { at } from './time'

export const byTheClock: LevelDef = {
  id: 'by-the-clock',
  number: 5,
  title: 'By the Clock',
  tagline: 'A harbour morning where everyone has an appointment',
  prepare: 'day-plan',
  briefing: [
    'Two feeders of 50 A each, and a day plan that does not wait. The ferry and the crane come to the same quay, and at 07:20 a crew starts work on the cable of feeder B.',
    'The plan under the board shows who comes when, and what each feeder will carry if you leave the board as it is. Act before the hatched parts get there.',
  ],
  lesson: {
    title: 'Appointments',
    text: 'A bar in the plan is the time someone is here, and it fills up while they have power. Leave them waiting too long and it no longer fits. A crew needs a dead cable, switched off on both sides.',
  },
  clock: { start: at(6), end: at(8, 10), rate: 1, waiting: 45 },
  objectives: [
    { kind: 'jobs', load: 'ferry' },
    { kind: 'jobs', load: 'crane' },
    { kind: 'supply', load: 'cold-store' },
    { kind: 'supply', load: 'radar' },
  ],
  hints: [
    'Ferry and crane together are too much for feeder A. The ferry is there first, and the crane has time to wait until it is charged.',
    'Before 07:20, open QB and S1 so the crew’s cable is dead. The tie then feeds the other side from A, so the radar never notices.',
    'While the crew works, A has to carry the second ferry as well. The cold store stays cold for 40 minutes without power, the radar only lasts 8.',
  ],
  size: { wide: [12, 7], tall: [6, 12.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 100, at: { wide: [0.95, 2.2], tall: [3, 0.7] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [2.3, 2.2], tall: [3, 2] } },
    { id: 'bus-a', kind: 'bus', label: 'A', at: { wide: [6.6, 2.2], tall: [1.5, 6.3] } },
    { id: 'bus-b', kind: 'bus', label: 'B', at: { wide: [6.6, 5], tall: [4.5, 6.3] } },
    { id: 'works', kind: 'earth', label: 'Cable crew', during: [at(7, 20), at(7, 45)], at: { wide: [3.5, 5], tall: [4.5, 4.25] } },
    { id: 'crane', kind: 'load', label: 'Crane', icon: 'i-lucide-construction', demand: 30, jobs: [{ from: at(6, 30), to: at(7, 15), minutes: 22 }], at: { wide: [10.87, 0.7], tall: [1.5, 11.5] } },
    { id: 'ferry', kind: 'load', label: 'Ferry', icon: 'i-lucide-ship', demand: 40, jobs: [{ from: at(6, 15), to: at(6, 55), minutes: 30 }, { from: at(7, 25), to: at(8, 5), minutes: 30 }], at: { wide: [10.87, 2.2], tall: [1.5, 8.7] } },
    { id: 'cold-store', kind: 'load', label: 'Cold store', icon: 'i-lucide-snowflake', demand: 30, battery: 40, at: { wide: [10.87, 5], tall: [4.5, 8.7] } },
    { id: 'radar', kind: 'load', label: 'Radar', icon: 'i-lucide-radar', demand: 10, battery: 8, at: { wide: [10.87, 6.4], tall: [4.5, 11.5] } },
  ],
  lines: [
    { id: 'supply', from: 'intake', to: 'hub', capacity: 125 },
    { id: 'QA', from: 'hub', to: 'bus-a', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'QA', rating: 50, closed: true }, via: { tall: [[1.5, 2]] }, deviceAt: { tall: 0.6 } },
    { id: 'QB', from: 'hub', to: 'works', capacity: 80, tone: 'violet', device: { kind: 'breaker', label: 'QB', rating: 50, closed: true }, via: { wide: [[2.3, 5]], tall: [[4.5, 2]] }, deviceAt: { wide: 0.47, tall: 0.68 } },
    { id: 'S1', from: 'works', to: 'bus-b', capacity: 80, device: { kind: 'switch', label: 'S1', closed: true } },
    { id: 'tie', from: 'bus-a', to: 'bus-b', capacity: 63, device: { kind: 'switch', label: 'Tie', closed: false } },
    { id: 'S2', from: 'bus-a', to: 'crane', capacity: 63, device: { kind: 'switch', label: 'S2', closed: false }, via: { wide: [[6.6, 0.7]], tall: [[0.17, 6.3], [0.17, 10], [1.5, 10]] }, deviceAt: { wide: 0.647, tall: 0.92 } },
    { id: 'S3', from: 'bus-a', to: 'ferry', capacity: 63, device: { kind: 'switch', label: 'S3', closed: false } },
    { id: 'S4', from: 'bus-b', to: 'cold-store', capacity: 63, device: { kind: 'switch', label: 'S4', closed: true } },
    { id: 'radar-feed', from: 'bus-b', to: 'radar', capacity: 63, via: { wide: [[6.6, 6.4]], tall: [[5.83, 6.3], [5.83, 10], [4.5, 10]] } },
  ],
  hold: 2,
  par: 0,
  allowedTrips: 0,
}
