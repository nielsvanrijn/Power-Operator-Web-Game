import type { LevelDef } from '../../sim/types'
import { at } from '../time'

export const timers: LevelDef = {
  id: 'timers',
  number: 9,
  title: 'Timers',
  tagline: 'Plan first, then watch',
  training: {
    icon: 'i-lucide-timer',
    guide: [
      { target: { part: 'T1' }, title: 'A timer', text: 'It switches by itself: on at its start, off when the job is done. You choose the start.' },
      { target: { panel: 'load' }, title: 'What is going to happen', text: 'Each bar is one timer. Below it you see what Main will carry. The hatched part is overload: laundry and bakery run at the same time.' },
      { target: { panel: 'load' }, title: 'Move a bar', text: 'Drag the bakery to the right, until nothing is hatched. You can also press T2 and move it with the buttons.', still: true, until: [{ kind: 'apart', lines: ['T1', 'T2'] }] },
      { target: { panel: 'skip' }, title: 'Start the night', text: 'The clock waited until your plan was ready. Now press the button to let it run.', until: [{ kind: 'started' }] },
      { target: { panel: 'load' }, title: 'And watch', text: 'The timers do the work. Skip ahead to the end of the night if you like.', until: [{ kind: 'won' }] },
    ],
    learned: ['A timer switches a job on and off by itself', 'The plan shows an overload before it happens', 'Move the bars first, then start the night'],
  },
  briefing: [],
  objectives: [{ kind: 'jobs', load: 'laundry' }, { kind: 'jobs', load: 'bakery' }, { kind: 'supply', load: 'town' }],
  hints: ['Laundry and bakery do not fit together. Put them one after the other.', 'Leave the laundry where it is, and let the bakery start at 23:30 or later.'],
  clock: { start: at(22), end: at(26), rate: 5 },
  planFirst: true,
  size: { wide: [12, 5.6], tall: [6, 9.8] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 80, at: { wide: [1.05, 2.8], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [5, 2.8], tall: [3, 3.4] } },
    { id: 'laundry', kind: 'load', label: 'Laundry', icon: 'i-lucide-washing-machine', demand: 30, jobs: [{ from: at(22, 15), to: at(26), minutes: 60 }], at: { wide: [10.87, 1], tall: [1.1, 8.8] } },
    { id: 'town', kind: 'load', label: 'Town', icon: 'i-lucide-building-2', demand: 10, at: { wide: [10.87, 2.8], tall: [3, 5.2] } },
    { id: 'bakery', kind: 'load', label: 'Bakery', icon: 'i-lucide-croissant', demand: 25, jobs: [{ from: at(22, 15), to: at(26), minutes: 60 }], at: { wide: [10.87, 4.6], tall: [4.9, 8.8] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 50, closed: true } },
    { id: 'T1', from: 'hub', to: 'laundry', capacity: 63, device: { kind: 'timer', label: 'T1', from: at(22, 30), minutes: 60, within: [at(22, 15), at(26)] }, via: { wide: [[5, 1]], tall: [[1.1, 3.4]] }, deviceAt: { wide: 0.6, tall: 0.72 } },
    { id: 'town-feed', from: 'hub', to: 'town', capacity: 63 },
    { id: 'T2', from: 'hub', to: 'bakery', capacity: 63, device: { kind: 'timer', label: 'T2', from: at(22, 45), minutes: 60, within: [at(22, 15), at(26)] }, via: { wide: [[5, 4.6]], tall: [[4.9, 3.4]] }, deviceAt: { wide: 0.6, tall: 0.72 } },
  ],
  hold: 2,
  par: 600,
  allowedTrips: 99,
}
