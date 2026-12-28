import type { LevelDef } from '../../sim/types'
import { at } from '../time'

export const flywheel: LevelDef = {
  id: 'flywheel',
  number: 14,
  title: 'Flywheel',
  tagline: 'Frequency, balance without a source',
  training: {
    icon: 'i-lucide-activity',
    guide: [
      { target: { part: 'mainland' }, title: 'The big grid does the work', text: 'So far a source made up every difference: use more, and it gives more. That keeps the frequency at 50 Hz. This one goes out at 06:06, as the plan shows.' },
      { target: { part: 'wheel' }, title: 'The flywheel takes over', text: 'The town uses 60 A and the wind gives 40. From 06:06 the wheel gives the 20 A that is missing, and slows down. Its speed is the frequency.', until: [{ kind: 'frequency', below: 49.5 }] },
      { target: { panel: 'frequency' }, title: 'Where it is going', text: 'The line is the frequency so far, the dashes are what comes if you do nothing. Stay between 49 and 51 Hz. At 48 or 52 everything shuts down.' },
      { target: { part: 'bank' }, title: 'Give what is missing', text: 'Set the battery bank to supply. It gives 20 A, exactly the shortage. One press goes to charge, the next to supply.', still: true, until: [{ kind: 'mode', node: 'bank', mode: 'supply' }] },
      { target: { panel: 'frequency' }, title: 'Balance keeps, it does not repair', text: 'The frequency stays where it is, below 50. Only a surplus brings it back up. At 06:40 the wind gets stronger, wait for that.', until: [{ kind: 'frequency', above: 49.9 }] },
      { target: { part: 'bank' }, title: 'Now there is too much', text: 'The wind gives 80 A and the bank adds 20. Press the bank until it charges, then it takes the 20 A that is left over.', still: true, until: [{ kind: 'mode', node: 'bank', mode: 'charge' }] },
      { target: { part: 'wheel' }, title: 'In balance', text: 'As much is made as is used. Keep it that way until 07:15.', until: [{ kind: 'won' }] },
    ],
    learned: ['Without a source, the flywheel gives or takes the difference', 'A shortage lowers the frequency, a surplus raises it', 'Balance only holds it; a surplus or a shortage brings it back to 50'],
  },
  briefing: [],
  clock: { start: at(6), end: at(7, 15), rate: 3 },
  objectives: [{ kind: 'supply', load: 'town' }],
  hints: ['The town uses 60 A. Add up what the wind and the bank give, and compare.', 'Frequency too low? Let the bank supply. Too high? Let it charge.'],
  size: { wide: [12, 5.8], tall: [6, 9.2] },
  nodes: [
    { id: 'mainland', kind: 'source', label: 'Mainland', icon: 'i-lucide-cable', capacity: 125, out: [at(6, 6), at(7, 15)], at: { wide: [1.1, 0.9], tall: [3, 0.7] } },
    { id: 'wind', kind: 'renewable', label: 'Wind farm', icon: 'i-lucide-wind', profile: [[at(6), 40], [at(6, 40), 80]], at: { wide: [1.1, 2.9], tall: [1.07, 1.9] } },
    { id: 'bus-1', kind: 'bus', label: 'H1', at: { wide: [4.1, 2.9], tall: [3, 3.8] } },
    { id: 'bus-2', kind: 'bus', label: 'H2', at: { wide: [6.4, 2.9], tall: [3, 5.6] } },
    { id: 'wheel', kind: 'flywheel', label: 'Flywheel', inertia: 300, at: { wide: [6.4, 0.9], tall: [1.07, 5.6] } },
    { id: 'bank', kind: 'store', label: 'Battery bank', capacity: 40, initial: 20, charging: 20, supply: 20, at: { wide: [6.4, 4.9], tall: [4.93, 5.6] } },
    { id: 'town', kind: 'load', label: 'Town', icon: 'i-lucide-house', demand: 60, at: { wide: [10.87, 2.9], tall: [3, 7.8] } },
  ],
  lines: [
    { id: 'QM', from: 'mainland', to: 'bus-1', capacity: 125, device: { kind: 'breaker', label: 'QM', rating: 100, closed: true }, via: { wide: [[4.1, 0.9]] }, deviceAt: { wide: 0.3, tall: 0.45 } },
    { id: 'QW', from: 'wind', to: 'bus-1', capacity: 125, device: { kind: 'breaker', label: 'QW', rating: 100, closed: true }, via: { tall: [[1.07, 3.8]] }, deviceAt: { tall: 0.3 } },
    { id: 'trunk', from: 'bus-1', to: 'bus-2', capacity: 160 },
    { id: 'wheel-feed', from: 'wheel', to: 'bus-2', capacity: 125 },
    { id: 'bank-feed', from: 'bank', to: 'bus-2', capacity: 63 },
    { id: 'town-feed', from: 'bus-2', to: 'town', capacity: 100, tone: 'violet' },
  ],
  hold: 2,
  par: 600,
  allowedTrips: 99,
}
