import type { LevelDef } from '../sim/types'

export const firstLight: LevelDef = {
  id: 'first-light',
  number: 1,
  title: 'First Light',
  tagline: 'Route power through the right junctions',
  briefing: [
    'The harbour is dark and the lighthouse runs on its battery. You have one intake and a few junctions to bring power to the quay.',
    'Two sites are earthed because crews are working on them. Never route power there: it is a dead short.',
  ],
  lesson: {
    title: 'Junctions',
    text: 'A junction joins one cable to one of the others; the solid line on the knob shows which. A route only exists if the junctions at both ends point at the same cable.',
  },
  objectives: [
    { kind: 'supply', load: 'lighthouse' },
    { kind: 'supply', load: 'ferry' },
    { kind: 'supply', load: 'market' },
  ],
  hints: [
    'Plan first: with the main breaker open the board is dead and nothing can go wrong.',
    'The north route passes the crew at the pier. Point J1 and J2 both at the south route.',
    'Q1 and Q2 are open switches in cables you need. J3 has to point at the market, not at the mill.',
  ],
  size: { wide: [12, 7.2], tall: [6, 12.1] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 125, at: { wide: [0.95, 3.2], tall: [3, 0.7] } },
    { id: 'J1', kind: 'selector', label: 'J1', common: 'main', ports: ['north-a', 'south'], portLabels: ['North route', 'South route'], initial: 0, at: { wide: [3.6, 3.2], tall: [3, 3] } },
    { id: 'pier', kind: 'earth', label: 'Pier works', at: { wide: [5, 0.9], tall: [1, 4.4] } },
    { id: 'J2', kind: 'selector', label: 'J2', common: 'trunk', ports: ['north-b', 'south'], portLabels: ['North route', 'South route'], initial: 0, at: { wide: [6.4, 3.2], tall: [3, 5.8] } },
    { id: 'quay', kind: 'bus', label: 'Quay', at: { wide: [7.9, 3.2], tall: [3, 7.4] } },
    { id: 'lighthouse', kind: 'load', label: 'Lighthouse', icon: 'i-lucide-tower-control', demand: 20, battery: 90, at: { wide: [11.05, 0.9], tall: [1, 8.8] } },
    { id: 'ferry', kind: 'load', label: 'Ferry dock', icon: 'i-lucide-ship', demand: 35, at: { wide: [11.05, 3.2], tall: [5, 8.8] } },
    { id: 'J3', kind: 'selector', label: 'J3', common: 'lane', ports: ['mill-spur', 'market-feed'], portLabels: ['Old mill', 'Night market'], initial: 0, at: { wide: [7.9, 5.1], tall: [3, 9.9] } },
    { id: 'market', kind: 'load', label: 'Night market', icon: 'i-lucide-store', demand: 25, at: { wide: [11.05, 5.1], tall: [1.1, 11.4] } },
    { id: 'mill', kind: 'earth', label: 'Old mill', at: { wide: [11.05, 6.5], tall: [4.9, 11.4] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'J1', capacity: 125, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 100, closed: false }, deviceAt: { wide: 0.57 } },
    { id: 'north-a', from: 'J1', to: 'pier', capacity: 125, via: { wide: [[3.6, 0.9]], tall: [[1, 3]] } },
    { id: 'north-b', from: 'pier', to: 'J2', capacity: 125, via: { wide: [[6.4, 0.9]], tall: [[1, 5.8]] } },
    { id: 'south', from: 'J1', to: 'J2', capacity: 125, device: { kind: 'switch', label: 'Q1', closed: false }, via: { wide: [[3.6, 5.6], [6.4, 5.6]], tall: [[5, 3], [5, 5.8]] } },
    { id: 'trunk', from: 'J2', to: 'quay', capacity: 125 },
    { id: 'light-feed', from: 'quay', to: 'lighthouse', capacity: 63, via: { wide: [[7.9, 0.9]], tall: [[1, 7.4]] } },
    { id: 'ferry-feed', from: 'quay', to: 'ferry', capacity: 63, device: { kind: 'switch', label: 'Q2', closed: false }, via: { tall: [[5, 7.4]] }, deviceAt: { wide: 0.4, tall: 0.36 } },
    { id: 'lane', from: 'quay', to: 'J3', capacity: 63 },
    { id: 'market-feed', from: 'J3', to: 'market', capacity: 63, via: { tall: [[1.1, 9.9]] } },
    { id: 'mill-spur', from: 'J3', to: 'mill', capacity: 63, via: { wide: [[7.9, 6.5]], tall: [[4.9, 9.9]] } },
  ],
  hold: 4,
  par: 30,
  allowedTrips: 0,
}
