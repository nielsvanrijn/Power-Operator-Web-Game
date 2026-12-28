import type { LevelDef } from '../../sim/types'

export const motors: LevelDef = {
  id: 'motors',
  number: 8,
  title: 'Motors',
  tagline: 'Heavy starts, one by one',
  training: {
    icon: 'i-lucide-fan',
    guide: [
      { target: { part: 'waterworks' }, title: 'A customer with a motor', text: 'Running, the waterworks need 20 A. But the first seconds, while the motor gets up to speed, it takes 80 A.' },
      { target: { part: 'S1' }, title: 'Start the first one', text: 'Main carries up to 60 A, and it can take more than that for a few seconds. Close S1.', still: true, until: [{ kind: 'closed', line: 'S1' }] },
      { target: { panel: 'load' }, title: 'Watch the peak', text: 'The hatched part is the start. It is over before Main gives up.', until: [{ kind: 'running', node: 'waterworks' }, { kind: 'tripped', line: 'main' }] },
      { target: { part: 'S2' }, title: 'Then the next', text: 'The waterworks are running, so there is room for the sawmill. Close S2.', until: [{ kind: 'closed', line: 'S2' }] },
      { target: { part: 'main' }, title: 'Both at once was too much', text: 'Open S2 first, or both motors start again together. Then press Main twice, and close S2 once the waterworks run.', when: { kind: 'tripped', line: 'main' }, until: [{ kind: 'closed', line: 'main' }] },
      { target: { panel: 'faults' }, title: 'After a power cut', text: 'Every motor that is still connected starts at the same moment. So open the switches first, then bring them back one by one.' },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'Both have to be up to speed. Keep it that way until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['A motor takes a lot more current while it starts', 'Start motors one after another', 'After a trip, open the switches before you reset'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'waterworks' }, { kind: 'supply', load: 'sawmill' }],
  hints: ['Close one switch, and wait until that motor runs before you close the other.', 'If Main has tripped: open S1 and S2, press Main twice, and start again.'],
  size: { wide: [12, 5], tall: [6, 9.8] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 120, at: { wide: [1.05, 2.5], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [5, 2.5], tall: [3, 3.6] } },
    { id: 'waterworks', kind: 'load', label: 'Waterworks', icon: 'i-lucide-droplet', demand: 20, motor: { amps: 80, seconds: 3 }, at: { wide: [10.87, 1.1], tall: [1.1, 8.8] } },
    { id: 'sawmill', kind: 'load', label: 'Sawmill', icon: 'i-lucide-axe', demand: 10, motor: { amps: 50, seconds: 3 }, at: { wide: [10.87, 3.9], tall: [4.9, 8.8] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 160, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 60, closed: true } },
    { id: 'S1', from: 'hub', to: 'waterworks', capacity: 125, device: { kind: 'switch', label: 'S1', closed: false }, via: { wide: [[5, 1.1]], tall: [[1.1, 3.6]] }, deviceAt: { wide: 0.6, tall: 0.66 } },
    { id: 'S2', from: 'hub', to: 'sawmill', capacity: 125, device: { kind: 'switch', label: 'S2', closed: false }, via: { wide: [[5, 3.9]], tall: [[4.9, 3.6]] }, deviceAt: { wide: 0.6, tall: 0.66 } },
  ],
  hold: 5,
  par: 600,
  allowedTrips: 99,
}
