import type { LevelDef } from '../../sim/types'

export const openRing: LevelDef = {
  id: 'open-ring',
  number: 15,
  title: 'Open ring',
  tagline: 'One branch, one breaker',
  training: {
    icon: 'i-lucide-circle-dashed',
    guide: [
      { target: { part: 'S1' }, title: 'Two ways in', text: 'This ring is closed: the town and the harbour each get power from both sides. That sounds safe, but tonight there is a storm.' },
      { target: { panel: 'faults' }, title: 'Wait for a branch', text: 'It falls on the cable at any moment now. Watch both breakers.', until: [{ kind: 'tripped', line: 'QA' }] },
      { target: { panel: 'log' }, title: 'Everyone is dark', text: 'A short draws current from every side that is connected. In a closed ring that takes out both breakers.' },
      { target: { part: 'QA' }, title: 'Switch QA back on', text: 'Press it twice: once to reset it, once to close it.', still: true, until: [{ kind: 'closed', line: 'QA' }] },
      { target: { part: 'QB' }, title: 'And QB', text: 'The same here.', still: true, until: [{ kind: 'closed', line: 'QB' }] },
      { target: { part: 'S1' }, title: 'Open the ring', text: 'Press S1. Nobody loses power, because each side has its own breaker now.', still: true, until: [{ kind: 'off', line: 'S1' }] },
      { target: { panel: 'faults' }, title: 'The next branch', text: 'Wait for it, and see who stays on.', until: [{ kind: 'tripped', line: 'QB' }] },
      { target: { part: 'S1' }, title: 'Only one side is out', text: 'The town did not notice. Close S1, and it helps the harbour out as well.', still: true, until: [{ kind: 'closed', line: 'S1' }] },
      { target: { part: 'QB' }, title: 'Back to normal', text: 'QB can go back on now, at your ease. Press it twice.', still: true, until: [{ kind: 'closed', line: 'QB' }] },
      { target: { panel: 'order' }, title: 'The storm is over', text: 'Keep both supplied until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['A short trips every breaker that feeds it', 'With the ring open, a fault takes out one side only', 'Close it to feed one side from the other'],
  },
  briefing: [],
  storm: { at: [3, 6], orders: [['town', 'harbour']] },
  objectives: [{ kind: 'supply', load: 'town' }, { kind: 'supply', load: 'harbour' }],
  hints: ['A tripped breaker takes two presses: reset, then close.', 'Open S1 while the storm lasts, and close it when one side needs help.'],
  size: { wide: [12, 5.6], tall: [6, 8.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 125, at: { wide: [1.05, 2.8], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [3.3, 2.8], tall: [3, 2.2] } },
    { id: 'town', kind: 'load', label: 'Town', icon: 'i-lucide-house', demand: 30, at: { wide: [10.4, 0.9], tall: [1.1, 5.4] } },
    { id: 'harbour', kind: 'load', label: 'Harbour', icon: 'i-lucide-anchor', demand: 30, at: { wide: [10.4, 4.7], tall: [4.9, 5.4] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 125 },
    { id: 'QA', from: 'hub', to: 'town', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'QA', rating: 63, closed: true }, via: { wide: [[3.3, 0.9]], tall: [[1.1, 2.2]] }, deviceAt: { wide: 0.6, tall: 0.75 } },
    { id: 'QB', from: 'hub', to: 'harbour', capacity: 80, tone: 'violet', device: { kind: 'breaker', label: 'QB', rating: 63, closed: true }, via: { wide: [[3.3, 4.7]], tall: [[4.9, 2.2]] }, deviceAt: { wide: 0.6, tall: 0.75 } },
    { id: 'S1', from: 'town', to: 'harbour', capacity: 80, device: { kind: 'switch', label: 'S1', closed: true }, via: { tall: [[1.1, 7.4], [4.9, 7.4]] } },
  ],
  hold: 3,
  par: 600,
  allowedTrips: 99,
}
