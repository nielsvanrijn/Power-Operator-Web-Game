import type { LevelDef } from '../sim/types'

export const twoHands: LevelDef = {
  id: 'two-hands',
  number: 4,
  title: 'Two Hands',
  tagline: 'Two generators, one town, and thin cables in between',
  briefing: [
    'The mainland link is down. Two diesel generators have to carry the town, and neither can do it alone.',
    'The market sits between them on two thin cables. Feed it from both sides and the halves are joined: from then on the current finds its own way. Watch the meters.',
  ],
  lesson: {
    title: 'Cables share the load',
    text: 'Current takes every open path at once, and more of it takes the shorter one. If a cable is overloaded, close a second path beside it and part of the load moves over.',
  },
  objectives: [
    { kind: 'supply', load: 'hospital' },
    { kind: 'supply', load: 'cannery' },
    { kind: 'supply', load: 'market' },
    { kind: 'supply', load: 'waterworks' },
  ],
  hints: [
    'Add up each half. The waterworks always hang on Gen 2, which can take 80 A, so there is no room for the cannery there.',
    'The market needs 35 A and each cable to it takes 20 A. It has to be fed from both sides, so S1 and S2 follow each other quickly.',
    'That still leaves S2 with too much, because Gen 2 also helps out the west through it. The tie gives that help a shorter way.',
  ],
  size: { wide: [12, 7.4], tall: [6, 10.7] },
  nodes: [
    { id: 'gen-1', kind: 'source', label: 'Gen 1', icon: 'i-lucide-fuel', capacity: 100, at: { wide: [0.95, 3.5], tall: [1.65, 0.7] } },
    { id: 'gen-2', kind: 'source', label: 'Gen 2', icon: 'i-lucide-fuel', capacity: 80, at: { wide: [11.05, 3.5], tall: [4.35, 0.7] } },
    { id: 'west', kind: 'bus', label: 'West', at: { wide: [3.9, 3.5], tall: [1.65, 2.8] } },
    { id: 'east', kind: 'bus', label: 'East', at: { wide: [8.1, 3.5], tall: [4.35, 2.8] } },
    { id: 'J1', kind: 'selector', label: 'J1', common: 'cannery-feed', ports: ['west-cannery', 'east-cannery'], portLabels: ['West', 'East'], initial: 1, at: { wide: [6, 2.1], tall: [3, 2.8] } },
    { id: 'cannery', kind: 'load', label: 'Cannery', icon: 'i-lucide-fish', demand: 60, at: { wide: [6, 0.65], tall: [3, 4.3] } },
    { id: 'hospital', kind: 'load', label: 'Hospital', icon: 'i-lucide-hospital', demand: 25, battery: 90, at: { wide: [2, 5], tall: [1.65, 5.65] } },
    { id: 'market', kind: 'load', label: 'Market', icon: 'i-lucide-store', demand: 35, at: { wide: [6, 6.7], tall: [3, 8.8] } },
    { id: 'waterworks', kind: 'load', label: 'Waterworks', icon: 'i-lucide-droplet', demand: 40, at: { wide: [10, 5], tall: [4.35, 5.65] } },
  ],
  lines: [
    { id: 'Q1', from: 'gen-1', to: 'west', capacity: 125, tone: 'blue', device: { kind: 'breaker', label: 'Q1', rating: 100, closed: false } },
    { id: 'Q2', from: 'gen-2', to: 'east', capacity: 125, tone: 'violet', device: { kind: 'breaker', label: 'Q2', rating: 80, closed: false } },
    { id: 'west-cannery', from: 'west', to: 'J1', capacity: 80, via: { wide: [[3.9, 2.1]] } },
    { id: 'east-cannery', from: 'east', to: 'J1', capacity: 80, via: { wide: [[8.1, 2.1]] } },
    { id: 'cannery-feed', from: 'J1', to: 'cannery', capacity: 80 },
    { id: 'west-hospital', from: 'west', to: 'hospital', capacity: 80, via: { wide: [[3.9, 5]] } },
    { id: 'east-waterworks', from: 'east', to: 'waterworks', capacity: 80, via: { wide: [[8.1, 5]] } },
    { id: 'tie', from: 'west', to: 'east', capacity: 20, device: { kind: 'switch', label: 'Tie', closed: false }, via: { tall: [[0.3, 2.8], [0.3, 10], [5.7, 10], [5.7, 2.8]] }, deviceAt: { wide: 0.28, tall: 0.449 }, meterAt: { wide: 0.73, tall: 0.551 } },
    { id: 'S1', from: 'hospital', to: 'market', capacity: 20, device: { kind: 'switch', label: 'S1', closed: false }, via: { wide: [[2, 6.7]], tall: [[1.65, 8.8]] }, deviceAt: { wide: 0.7, tall: 0.18 }, meterAt: { wide: 0.131, tall: 0.44 } },
    { id: 'S2', from: 'market', to: 'waterworks', capacity: 20, device: { kind: 'switch', label: 'S2', closed: false }, via: { wide: [[10, 6.7]], tall: [[4.35, 8.8]] }, deviceAt: { wide: 0.3, tall: 0.82 }, meterAt: { wide: 0.869, tall: 0.56 } },
  ],
  hold: 5,
  par: 45,
  allowedTrips: 0,
}
