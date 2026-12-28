import type { LevelDef } from '../sim/types'

export const coldStart: LevelDef = {
  id: 'cold-start',
  number: 7,
  title: 'Cold Start',
  tagline: 'One small generator and three heavy motors',
  prepare: 'motors',
  briefing: [
    'The storm took the whole grid down. You have one generator of 90 A, a battery bank that is almost empty, and a hospital on its own battery.',
    'Running, everything fits. Starting does not: a motor takes five times its normal current for the first seconds. Bring the town back one motor at a time.',
  ],
  lesson: {
    title: 'Starting current',
    text: 'Let the battery bank supply while a motor starts, so the generator does not have to do it alone. Then set it to charge for the next one. If the breaker trips, open the switches first, or all motors start at once.',
  },
  objectives: [
    { kind: 'supply', load: 'hospital' },
    { kind: 'supply', load: 'waterworks' },
    { kind: 'supply', load: 'cold-store' },
    { kind: 'supply', load: 'sawmill' },
  ],
  hints: [
    'The hospital has no motor. It can go on right away, and its battery does not wait.',
    'Start the heaviest motor first, while little else is running. The waterworks need 150 A for four seconds.',
    'Set the battery bank to supply just before you close the switch of a motor, and to charge as soon as it runs. One start takes 3 Ah.',
  ],
  size: { wide: [12, 7], tall: [6, 11] },
  nodes: [
    { id: 'gen', kind: 'source', label: 'Generator', icon: 'i-lucide-fuel', capacity: 90, at: { wide: [0.95, 3.5], tall: [3, 0.7] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [4.2, 3.5], tall: [3, 3.3] } },
    { id: 'north', kind: 'bus', label: 'N', at: { wide: [6.2, 2.1], tall: [1.1, 4.5] } },
    { id: 'south', kind: 'bus', label: 'S', at: { wide: [6.2, 4.9], tall: [4.9, 4.5] } },
    { id: 'hospital', kind: 'load', label: 'Hospital', icon: 'i-lucide-hospital', demand: 20, battery: 45, at: { wide: [10.87, 0.7], tall: [1.1, 6.95] } },
    { id: 'waterworks', kind: 'load', label: 'Waterworks', icon: 'i-lucide-droplet', demand: 30, motor: { amps: 150, seconds: 4 }, at: { wide: [10.87, 2.1], tall: [1.1, 10.2] } },
    { id: 'cold-store', kind: 'load', label: 'Cold store', icon: 'i-lucide-snowflake', demand: 20, motor: { amps: 100, seconds: 4 }, at: { wide: [10.87, 4.9], tall: [4.9, 6.95] } },
    { id: 'sawmill', kind: 'load', label: 'Sawmill', icon: 'i-lucide-axe', demand: 15, motor: { amps: 75, seconds: 4 }, at: { wide: [10.87, 6.3], tall: [4.9, 10.2] } },
    { id: 'bank', kind: 'store', label: 'Battery bank', capacity: 9, initial: 4, charging: 20, supply: 45, at: { wide: [7.7, 3.5], tall: [3, 5.3] } },
  ],
  lines: [
    { id: 'main', from: 'gen', to: 'hub', capacity: 200, tone: 'blue', device: { kind: 'breaker', label: 'QG', rating: 90, closed: false } },
    { id: 'to-north', from: 'hub', to: 'north', capacity: 200, via: { wide: [[4.2, 2.1]], tall: [[1.1, 3.3]] } },
    { id: 'to-south', from: 'hub', to: 'south', capacity: 200, via: { wide: [[4.2, 4.9]], tall: [[4.9, 3.3]] } },
    { id: 'bank-feed', from: 'hub', to: 'bank', capacity: 63 },
    { id: 'S1', from: 'north', to: 'hospital', capacity: 63, device: { kind: 'switch', label: 'S1', closed: false }, via: { wide: [[6.2, 0.7]] }, deviceAt: { wide: 0.66 } },
    { id: 'S2', from: 'north', to: 'waterworks', capacity: 160, device: { kind: 'switch', label: 'S2', closed: false }, via: { tall: [[0.15, 4.5], [0.15, 8.3], [1.1, 8.3]] }, deviceAt: { tall: 0.9 } },
    { id: 'S3', from: 'south', to: 'cold-store', capacity: 160, device: { kind: 'switch', label: 'S3', closed: false } },
    { id: 'S4', from: 'south', to: 'sawmill', capacity: 160, device: { kind: 'switch', label: 'S4', closed: false }, via: { wide: [[6.2, 6.3]], tall: [[5.85, 4.5], [5.85, 8.3], [4.9, 8.3]] }, deviceAt: { wide: 0.66, tall: 0.9 } },
  ],
  hold: 5,
  par: 60,
  allowedTrips: 0,
}
