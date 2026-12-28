import type { LevelDef } from '../../sim/types'

export const fuseOrder: LevelDef = {
  id: 'fuse-order',
  number: 10,
  title: 'Fuse order',
  tagline: 'Which fuse goes first',
  training: {
    icon: 'i-lucide-list-ordered',
    guide: [
      { target: { part: 'feeder' }, title: 'Two fuses in a row', text: 'F1 feeds everyone. Behind it, F2 feeds only the library. Both are 40 A, and that carries the load easily.' },
      { target: { part: 'library' }, title: 'A branch on the cable', text: 'It storms. Watch what happens when a branch hits the cable of the library.', until: [{ kind: 'blown', line: 'library-feed' }] },
      { target: { panel: 'faults' }, title: 'Both are gone', text: 'The short ran through both fuses. They are the same size, so both melted, and the kiosk is dark too. There was nothing wrong there.' },
      { target: { part: 'feeder' }, title: 'The big one above', text: 'The smallest fuse goes first. Press F1 and fit 63 A: that still fits its cable.', still: true, until: [{ kind: 'fused', line: 'feeder', rating: 63 }] },
      { target: { part: 'library-feed' }, title: 'The small one below', text: 'Press F2 and fit 32 A. It carries the 20 A of the library, and is smaller than F1.', still: true, until: [{ kind: 'fused', line: 'library-feed', rating: 32 }] },
      { target: { part: 'library' }, title: 'Here comes the next one', text: 'The same place, the same short.', until: [{ kind: 'blown', line: 'library-feed' }, { kind: 'won' }] },
      { target: { part: 'kiosk' }, title: 'Only the library', text: 'F2 melted before F1 noticed anything. The kiosk kept its power.' },
      { target: { part: 'library-feed' }, title: 'One new fuse', text: 'Fit another 32 A in F2, and everyone is back.', still: true, until: [{ kind: 'fused', line: 'library-feed', rating: 32 }] },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'The storm is over. Keep it that way until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['A short runs through every fuse on its way', 'The smallest one melts, and two of the same size melt together', 'Load ≤ fuse ≤ cable, and smaller towards the customer'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'library' }, { kind: 'supply', load: 'kiosk' }],
  hints: ['F2 has to be smaller than F1, or both melt.', 'F1 takes the 63 A fuse, F2 a 32 A fuse.'],
  storm: { at: [2, 4], orders: [['library', 'library']] },
  size: { wide: [12, 5], tall: [6, 11.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 100, at: { wide: [1.05, 2.5], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [5.4, 2.5], tall: [3, 4.4] } },
    { id: 'library', kind: 'load', label: 'Library', icon: 'i-lucide-library', demand: 20, at: { wide: [10.87, 1.1], tall: [1.1, 10.2] } },
    { id: 'kiosk', kind: 'load', label: 'Kiosk', icon: 'i-lucide-store', demand: 10, at: { wide: [10.87, 3.9], tall: [4.9, 10.2] } },
  ],
  lines: [
    { id: 'feeder', from: 'intake', to: 'hub', capacity: 63, tone: 'blue', device: { kind: 'fuse', label: 'F1', rating: 40 }, deviceAt: { wide: 0.275, tall: 0.3 }, meterAt: { wide: 0.735, tall: 0.75 } },
    { id: 'library-feed', from: 'hub', to: 'library', capacity: 40, device: { kind: 'fuse', label: 'F2', rating: 40 }, via: { wide: [[5.4, 1.1]], tall: [[1.1, 4.4]] }, deviceAt: { wide: 0.42, tall: 0.48 }, meterAt: { wide: 0.8, tall: 0.8 } },
    { id: 'kiosk-feed', from: 'hub', to: 'kiosk', capacity: 20, device: { kind: 'fuse', label: 'F3', rating: 20 }, via: { wide: [[5.4, 3.9]], tall: [[4.9, 4.4]] }, deviceAt: { wide: 0.42, tall: 0.48 }, meterAt: { wide: 0.8, tall: 0.8 } },
  ],
  fuseStock: [20, 32, 32, 32, 63, 63],
  hold: 4,
  par: 600,
  allowedTrips: 99,
}
