import type { LevelDef } from '../sim/types'
import { at } from './time'

export const islandMode: LevelDef = {
  id: 'island-mode',
  number: 13,
  title: 'Island Mode',
  tagline: 'Six hours without the mainland, on wind, a battery and your own judgement',
  prepare: 'flywheel',
  briefing: [
    'The sea cable goes out for repairs from 23:00 to 05:00. Until it is back, the island has to make exactly what it uses, minute by minute. What you miss or have left over, the flywheel gives or takes, and that changes the frequency.',
    'Below 48 Hz or above 52 Hz everything shuts itself down. The ferry has to charge and the ice plant has to freeze its load before the cable is back, but you choose when. The diesel set helps, as long as there is fuel.',
  ],
  lesson: {
    title: 'Holding 50 Hz',
    text: 'Too little power and the flywheel slows down, too much and it speeds up. In the plan, the dashed line shows where the frequency goes if the board stays as it is. Keep it between 49 and 51 Hz.',
  },
  clock: { start: at(22), end: at(29, 30), rate: 3, spare: 30 },
  objectives: [
    { kind: 'supply', load: 'town' },
    { kind: 'jobs', load: 'ferry' },
    { kind: 'jobs', load: 'ice' },
  ],
  hints: [
    'Charge the battery while the mainland still pays for it. From 23:00 the town uses 20 A more than the wind gives, and that is just what the battery supplies.',
    'The strong wind between 00:30 and 02:15 is the moment for the ferry, with the battery or the ice plant beside it. Too much wind all the same? Open QW for a moment.',
    'A small shortage and a small surplus in turn is balance too. When the ice plant asks a little too much, let it rest until the frequency has come back up.',
  ],
  size: { wide: [12, 6.8], tall: [6, 9.9] },
  nodes: [
    { id: 'mainland', kind: 'source', label: 'Mainland', icon: 'i-lucide-cable', capacity: 125, out: [at(23), at(29)], at: { wide: [1.1, 1.2], tall: [3, 0.7] } },
    { id: 'wind', kind: 'renewable', label: 'Wind farm', icon: 'i-lucide-wind', profile: [[at(22), 40], [at(24, 30), 70], [at(25), 100], [at(26), 60], [at(26, 30), 20], [at(27, 45), 70]], at: { wide: [1.1, 3.4], tall: [1.07, 1.9] } },
    { id: 'diesel', kind: 'store', label: 'Diesel set', fuel: true, capacity: 40, initial: 40, charging: 0, supply: 30, at: { wide: [1.1, 5.6], tall: [4.93, 1.9] } },
    { id: 'bus-1', kind: 'bus', label: 'H1', at: { wide: [4, 3.4], tall: [3, 4.2] } },
    { id: 'bus-2', kind: 'bus', label: 'H2', at: { wide: [5.6, 3.4], tall: [3, 5.6] } },
    { id: 'bus-3', kind: 'bus', label: 'H3', at: { wide: [7.6, 3.4], tall: [3, 7] } },
    { id: 'wheel', kind: 'flywheel', label: 'Flywheel', inertia: 500, at: { wide: [5.6, 1.2], tall: [1.07, 5.6] } },
    { id: 'bank', kind: 'store', label: 'Battery bank', capacity: 60, initial: 15, charging: 20, supply: 20, at: { wide: [5.6, 5.6], tall: [4.93, 5.6] } },
    { id: 'town', kind: 'load', label: 'Town', icon: 'i-lucide-house', demand: 60, battery: 10, profile: [[at(22), 60], [at(24), 40], [at(28, 30), 60]], at: { wide: [10.87, 1.2], tall: [1.07, 8.9] } },
    { id: 'ferry', kind: 'load', label: 'Ferry', icon: 'i-lucide-ship', demand: 40, jobs: [{ from: at(24), to: at(28, 30), minutes: 75 }], at: { wide: [10.87, 3.4], tall: [3, 8.9] } },
    { id: 'ice', kind: 'load', label: 'Ice plant', icon: 'i-lucide-snowflake', demand: 20, jobs: [{ from: at(23, 30), to: at(29), minutes: 90 }], at: { wide: [10.87, 5.6], tall: [4.93, 8.9] } },
  ],
  lines: [
    { id: 'QM', from: 'mainland', to: 'bus-1', capacity: 125, device: { kind: 'breaker', label: 'QM', rating: 100, closed: true }, via: { wide: [[4, 1.2]] }, deviceAt: { wide: 0.3, tall: 0.45 } },
    { id: 'QW', from: 'wind', to: 'bus-1', capacity: 125, device: { kind: 'breaker', label: 'QW', rating: 100, closed: true }, via: { tall: [[1.07, 4.2]] }, deviceAt: { wide: 0.5, tall: 0.3 } },
    { id: 'diesel-feed', from: 'diesel', to: 'bus-1', capacity: 63, via: { wide: [[4, 5.6]], tall: [[4.93, 4.2]] } },
    { id: 'trunk', from: 'bus-1', to: 'bus-2', capacity: 160 },
    { id: 'wheel-feed', from: 'wheel', to: 'bus-2', capacity: 125 },
    { id: 'bank-feed', from: 'bank', to: 'bus-2', capacity: 63 },
    { id: 'main', from: 'bus-2', to: 'bus-3', capacity: 160 },
    { id: 'town-feed', from: 'bus-3', to: 'town', capacity: 80, tone: 'violet', via: { wide: [[7.6, 1.2]], tall: [[1.07, 7]] } },
    { id: 'S1', from: 'bus-3', to: 'ferry', capacity: 63, tone: 'blue', device: { kind: 'switch', label: 'S1', closed: false } },
    { id: 'S2', from: 'bus-3', to: 'ice', capacity: 63, tone: 'blue', device: { kind: 'switch', label: 'S2', closed: false }, via: { wide: [[7.6, 5.6]], tall: [[4.93, 7]] }, deviceAt: { wide: 0.7, tall: 0.7 } },
  ],
  hold: 2,
  par: 0,
  allowedTrips: 0,
}
