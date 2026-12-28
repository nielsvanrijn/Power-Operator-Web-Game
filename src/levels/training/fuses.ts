import type { LevelDef } from '../../sim/types'

export const fuses: LevelDef = {
  id: 'fuses',
  number: 4,
  title: 'Fuses',
  tagline: 'Load, fuse and cable',
  training: {
    icon: 'i-lucide-unplug',
    guide: [
      { target: { part: 'clinic-feed' }, title: 'A fuse holder', text: 'A fuse guards the cable behind it. It melts when it carries too much, and then it is gone for good. This holder is empty.' },
      { target: { meter: 'clinic-feed' }, title: 'What the cable can take', text: 'The gauge shows the current and the limit of this cable: 40 A. Above that it starts to smoke, and in the end it burns through.' },
      { target: { part: 'clinic-feed' }, title: 'Open the holder', text: 'Press F1.', until: [{ kind: 'selected', id: 'clinic-feed' }, { kind: 'fused', line: 'clinic-feed', rating: 32 }] },
      { target: { panel: 'details' }, title: 'Pick a fuse', text: 'It has to carry the load, and be no larger than the cable. The clinic needs 25 A, the cable takes 40 A: fit the 32 A fuse.', until: [{ kind: 'fused', line: 'clinic-feed', rating: 32 }] },
      { target: { part: 'bakery-feed' }, title: 'Now the bakery', text: 'The bakery needs 15 A and its cable takes 20 A. Press F2 and fit the right fuse.', until: [{ kind: 'fused', line: 'bakery-feed', rating: 20 }] },
      { target: { part: 'main' }, title: 'Switch on', text: 'Both cables are protected. Switch on Main.', until: [{ kind: 'closed', line: 'main' }] },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'Keep it that way until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['Load ≤ fuse ≤ cable', 'A blown fuse is gone, a tripped breaker is not', 'A gauge shows what a cable carries and can take'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'clinic' }, { kind: 'supply', load: 'bakery' }],
  hints: ['For each holder: load ≤ fuse ≤ cable.', 'F1 takes the 32 A fuse, F2 the 20 A fuse. Then switch on Main.'],
  size: { wide: [12, 5], tall: [6, 10.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 100, at: { wide: [1.05, 2.5], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [4.3, 2.5], tall: [3, 3.5] } },
    { id: 'clinic', kind: 'load', label: 'Clinic', icon: 'i-lucide-cross', demand: 25, at: { wide: [10.87, 1.1], tall: [1.1, 9.3] } },
    { id: 'bakery', kind: 'load', label: 'Bakery', icon: 'i-lucide-croissant', demand: 15, at: { wide: [10.87, 3.9], tall: [4.9, 9.3] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 63, closed: false } },
    { id: 'clinic-feed', from: 'hub', to: 'clinic', capacity: 40, device: { kind: 'fuse', label: 'F1', rating: null }, via: { wide: [[4.3, 1.1]], tall: [[1.1, 3.5]] }, deviceAt: { wide: 0.42, tall: 0.48 }, meterAt: { wide: 0.8, tall: 0.8 } },
    { id: 'bakery-feed', from: 'hub', to: 'bakery', capacity: 20, device: { kind: 'fuse', label: 'F2', rating: null }, via: { wide: [[4.3, 3.9]], tall: [[4.9, 3.5]] }, deviceAt: { wide: 0.42, tall: 0.48 }, meterAt: { wide: 0.8, tall: 0.8 } },
  ],
  fuseStock: [20, 20, 32, 32, 63],
  fuseNeeds: [{ min: 15, max: 20 }, { min: 25, max: 40 }],
  hold: 4,
  par: 600,
  allowedTrips: 99,
}
