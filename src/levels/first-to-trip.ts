import type { LevelDef } from '../sim/types'
import { at } from './time'

export const firstToTrip: LevelDef = {
  id: 'first-to-trip',
  number: 9,
  title: 'First to Trip',
  tagline: 'A storm is coming, and a branch should cost one street, not the town',
  prepare: 'fuse-order',
  briefing: [
    'Tonight the wind will drop branches on the cables. You cannot stop that. What you can do is make sure that each one puts out one customer, and not half the town.',
    'Fit all six fuses before the storm. After every branch, fit a new one, as long as your stock lasts.',
  ],
  lesson: {
    title: 'Who goes first',
    text: 'A short runs through every fuse on its way, and the smallest one melts. So a fuse near a customer has to be smaller than the one above it. Two of the same size go together.',
  },
  clock: { start: at(22), end: at(24, 30), rate: 2, waiting: 45 },
  storm: {
    during: [at(22, 30), at(24, 10)],
    at: [at(22, 40), at(23, 20), at(24)],
    orders: [
      ['harbour', 'bus-b', 'station'],
      ['station', 'old-town', 'bus-a'],
      ['bus-a', 'harbour', 'hospital'],
      ['old-town', 'bus-b', 'station'],
    ],
  },
  planFirst: true,
  objectives: [
    { kind: 'supply', load: 'hospital' },
    { kind: 'supply', load: 'harbour' },
    { kind: 'supply', load: 'station' },
    { kind: 'supply', load: 'old-town' },
  ],
  hints: [
    'First the usual rule: load ≤ fuse ≤ cable. The station needs 40 A from 23:00, so look at the plan as well.',
    'Then compare each street with its feeder. A 63 A fuse fits the cable of the station, but it is as large as F2, and then both melt.',
    'Think of the spares. Cable A takes 80 A and cable B only 63 A: use the 80 A fuse for F1, so a 63 A stays behind that fits both.',
  ],
  size: { wide: [12, 7], tall: [6, 12.3] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 160, at: { wide: [0.95, 3.5], tall: [3, 0.7] } },
    { id: 'yard', kind: 'bus', label: 'Yard', at: { wide: [3.9, 3.5], tall: [3, 2.6] } },
    { id: 'bus-a', kind: 'bus', label: 'A', at: { wide: [6.2, 1.55], tall: [1.12, 5.2] } },
    { id: 'bus-b', kind: 'bus', label: 'B', at: { wide: [6.2, 5.45], tall: [4.88, 5.2] } },
    { id: 'hospital', kind: 'load', label: 'Hospital', icon: 'i-lucide-hospital', demand: 25, battery: 20, at: { wide: [10.87, 0.75], tall: [1.12, 7.95] } },
    { id: 'harbour', kind: 'load', label: 'Harbour', icon: 'i-lucide-anchor', demand: 30, at: { wide: [10.87, 2.35], tall: [1.12, 11.5] } },
    { id: 'station', kind: 'load', label: 'Station', icon: 'i-lucide-train-front', demand: 20, profile: [[at(22), 20], [at(23), 40]], at: { wide: [10.87, 4.65], tall: [4.88, 7.95] } },
    { id: 'old-town', kind: 'load', label: 'Old Town', icon: 'i-lucide-house', demand: 15, at: { wide: [10.87, 6.25], tall: [4.88, 11.5] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'yard', capacity: 160, device: { kind: 'breaker', label: 'Main', rating: 125, closed: true } },
    { id: 'feeder-a', from: 'yard', to: 'bus-a', capacity: 80, tone: 'blue', device: { kind: 'fuse', label: 'F1', rating: null }, via: { wide: [[3.9, 1.55]], tall: [[1.12, 2.6]] }, deviceAt: { wide: 0.739, tall: 0.58 }, meterAt: { wide: 0.174, tall: 0.85 } },
    { id: 'feeder-b', from: 'yard', to: 'bus-b', capacity: 63, tone: 'violet', device: { kind: 'fuse', label: 'F2', rating: null }, via: { wide: [[3.9, 5.45]], tall: [[4.88, 2.6]] }, deviceAt: { wide: 0.739, tall: 0.58 }, meterAt: { wide: 0.174, tall: 0.85 } },
    { id: 'hospital-feed', from: 'bus-a', to: 'hospital', capacity: 40, device: { kind: 'fuse', label: 'F3', rating: null }, via: { wide: [[6.2, 0.75]] }, deviceAt: { wide: 0.395, tall: 0.33 }, meterAt: { wide: 0.774, tall: 0.78 } },
    { id: 'harbour-feed', from: 'bus-a', to: 'harbour', capacity: 63, device: { kind: 'fuse', label: 'F4', rating: null }, via: { wide: [[6.2, 2.35]], tall: [[0.13, 5.2], [0.13, 8.8], [1.12, 8.8]] }, deviceAt: { wide: 0.395, tall: 0.79 }, meterAt: { wide: 0.774, tall: 0.91 } },
    { id: 'station-feed', from: 'bus-b', to: 'station', capacity: 63, device: { kind: 'fuse', label: 'F5', rating: null }, via: { wide: [[6.2, 4.65]] }, deviceAt: { wide: 0.395, tall: 0.33 }, meterAt: { wide: 0.774, tall: 0.78 } },
    { id: 'old-feed', from: 'bus-b', to: 'old-town', capacity: 32, device: { kind: 'fuse', label: 'F6', rating: null }, via: { wide: [[6.2, 6.25]], tall: [[5.87, 5.2], [5.87, 8.8], [4.88, 8.8]] }, deviceAt: { wide: 0.395, tall: 0.79 }, meterAt: { wide: 0.774, tall: 0.91 } },
  ],
  fuseStock: [20, 20, 32, 32, 40, 40, 50, 63, 63, 80],
  fuseNeeds: [
    { min: 55, max: 80 },
    { min: 55, max: 63 },
    { min: 25, max: 40 },
    { min: 30, max: 63 },
    { min: 40, max: 63 },
    { min: 15, max: 32 },
  ],
  hold: 2,
  par: 0,
  allowedTrips: 3,
}
