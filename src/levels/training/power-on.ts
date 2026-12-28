import type { LevelDef } from '../../sim/types'

export const powerOn: LevelDef = {
  id: 'power-on',
  number: 1,
  title: 'Power on',
  tagline: 'Source, breaker, customer',
  training: {
    icon: 'i-lucide-power',
    guide: [
      { target: { part: 'intake' }, title: 'Power comes in here', text: 'This is the intake, the source of the grid. It delivers up to 100 A.' },
      { target: { part: 'kiosk' }, title: 'And this is where it has to go', text: 'The kiosk is a customer. It needs 20 A and is dark now. A hollow dot on a cable means no power.' },
      { target: { part: 'main' }, title: 'Switch on the breaker', text: 'Press Main. With the keyboard: arrow keys to move over the board, Enter to press.', until: [{ kind: 'closed', line: 'main' }] },
      { target: { panel: 'details' }, title: 'Part details', text: 'Whatever you press is explained here: what it does, its limit, and what you can do with it.' },
      { target: { panel: 'order' }, title: 'Work order', text: 'This is what a shift asks for. A branch lights up as soon as its customer has power.' },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'Everything on the order has power. Keep it that way until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['A breaker connects a source to its customers', 'Part details explains whatever you press', 'Meet the work order, then hold it stable'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'kiosk' }],
  hints: ['Press the Main breaker, between the intake and the kiosk.'],
  size: { wide: [9, 5], tall: [6, 6.6] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 100, at: { wide: [1.6, 2.5], tall: [3, 1] } },
    { id: 'kiosk', kind: 'load', label: 'Kiosk', icon: 'i-lucide-store', demand: 20, at: { wide: [7.3, 2.5], tall: [3, 5.6] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'kiosk', capacity: 63, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 50, closed: false } },
  ],
  hold: 4,
  par: 600,
  allowedTrips: 99,
}
