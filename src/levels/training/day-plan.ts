import type { LevelDef } from '../../sim/types'
import { at } from '../time'

export const dayPlan: LevelDef = {
  id: 'day-plan',
  number: 6,
  title: 'Day plan',
  tagline: 'Work by the clock',
  training: {
    icon: 'i-lucide-calendar-clock',
    guide: [
      { target: { panel: 'clock' }, title: 'A shift by the clock', text: 'This is the time of day. The shift lasts until a set hour, and people come and go in the meantime.' },
      { target: { panel: 'load' }, title: 'The day plan', text: 'Everything that is going to happen is on it. The ferry comes at 08:20, and a crew works on a cable from 09:20 to 09:45. The white line is now.' },
      { target: { part: 'S1' }, title: 'Be ready for the ferry', text: 'It needs 30 A for half an hour. Close S1, then it gets power as soon as it is here.', still: true, until: [{ kind: 'closed', line: 'S1' }, { kind: 'served', node: 'ferry' }] },
      { target: { panel: 'skip' }, title: 'Nothing to do? Skip ahead', text: 'The clock then runs fast, and slows down by itself just before something happens. Press it until the bar of the ferry is full.', until: [{ kind: 'served', node: 'ferry' }] },
      { target: { part: 'S2' }, title: 'Now the crew', text: 'They tie the cable to the kiosk to earth. Open S2 before they start, or it is a short circuit.', still: true, until: [{ kind: 'off', line: 'S2' }, { kind: 'reached', minute: at(9, 45) }] },
      { target: { panel: 'skip' }, title: 'Let them work', text: 'Skip ahead until the crew has left at 09:45.', until: [{ kind: 'reached', minute: at(9, 45) }] },
      { target: { part: 'main' }, title: 'Main tripped', text: 'The cable was still live when they started. Press Main twice.', when: { kind: 'tripped', line: 'main' }, still: true, until: [{ kind: 'closed', line: 'main' }] },
      { target: { part: 'S2' }, title: 'The cable is free', text: 'Close S2, so the kiosk has power again.', still: true, until: [{ kind: 'closed', line: 'S2' }] },
      { target: { panel: 'order' }, title: 'Until the end', text: 'A shift like this is over at its last hour, here 10:00. Skip ahead once more.', until: [{ kind: 'won' }] },
    ],
    learned: ['The day plan shows who comes, when, and for how long', 'A crew needs a dead cable for as long as it works', 'Skip ahead stops before something needs you'],
  },
  briefing: [],
  objectives: [{ kind: 'jobs', load: 'ferry' }, { kind: 'supply', load: 'kiosk' }],
  hints: ['Close S1 before the ferry comes. It has to be connected for half an hour.', 'Open S2 before 09:20 and close it again after 09:45.'],
  clock: { start: at(8), end: at(10), rate: 2 },
  size: { wide: [12, 5.2], tall: [6, 10.2] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 80, at: { wide: [1.05, 2.6], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [4.4, 2.6], tall: [3, 3.2] } },
    { id: 'ferry', kind: 'load', label: 'Ferry', icon: 'i-lucide-ship', demand: 30, jobs: [{ from: at(8, 20), to: at(9, 15), minutes: 30 }], at: { wide: [10.87, 1.1], tall: [1.1, 9.2] } },
    { id: 'crew', kind: 'earth', label: 'Cable crew', during: [at(9, 20), at(9, 45)], at: { wide: [8.3, 4.1], tall: [4.9, 7.1] } },
    { id: 'kiosk', kind: 'load', label: 'Kiosk', icon: 'i-lucide-store', demand: 15, at: { wide: [10.87, 4.1], tall: [4.9, 9.2] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 63, closed: true } },
    { id: 'S1', from: 'hub', to: 'ferry', capacity: 63, device: { kind: 'switch', label: 'S1', closed: false }, via: { wide: [[4.4, 1.1]], tall: [[1.1, 3.2]] }, deviceAt: { wide: 0.6 } },
    { id: 'S2', from: 'hub', to: 'crew', capacity: 63, device: { kind: 'switch', label: 'S2', closed: true }, via: { wide: [[4.4, 4.1]], tall: [[4.9, 3.2]] }, deviceAt: { wide: 0.66, tall: 0.66 } },
    { id: 'kiosk-feed', from: 'crew', to: 'kiosk', capacity: 63 },
  ],
  hold: 2,
  par: 600,
  allowedTrips: 99,
}
