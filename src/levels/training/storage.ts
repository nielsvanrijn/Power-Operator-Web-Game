import type { LevelDef } from '../../sim/types'

export const storage: LevelDef = {
  id: 'storage',
  number: 7,
  title: 'Sun and storage',
  tagline: 'Solar field, battery bank',
  training: {
    icon: 'i-lucide-battery-charging',
    guide: [
      { target: { part: 'solar' }, title: 'Power from the sun', text: 'A solar field or a wind farm gives what the weather allows. There is nothing to switch, but the intake has to deliver that much less.' },
      { target: { panel: 'order' }, title: 'Whose power goes where', text: 'With more than one source, a band runs from each of them to its customers. The wider the band, the more current.' },
      { target: { part: 'bank' }, title: 'Fill the battery bank', text: 'It is nearly empty. Press it, so it starts to charge.', still: true, until: [{ kind: 'mode', node: 'bank', mode: 'charge' }, { kind: 'charged', node: 'bank', amount: 2 }] },
      { target: { panel: 'load' }, title: 'One more customer', text: 'While it charges, the bank draws current like everybody else. Main carries 15 A more now. Wait until it is well filled.', until: [{ kind: 'charged', node: 'bank', amount: 2 }] },
      { target: { part: 'bank' }, title: 'Now turn it round', text: 'The fair wants 30 A more, and that is too much for Main. Press the bank again, so it supplies.', still: true, until: [{ kind: 'mode', node: 'bank', mode: 'supply' }] },
      { target: { part: 'S1' }, title: 'Open the fair', text: 'Close S1. Main carries only what sun and bank do not.', still: true, until: [{ kind: 'closed', line: 'S1' }] },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'The bank lasts for a few seconds. That is enough to fill the bar.', until: [{ kind: 'won' }] },
    ],
    learned: ['Sun and wind take load off the intake', 'Pressing a battery bank goes from rest to charge to supply', 'Charge while there is room, supply at the peak'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'town' }, { kind: 'supply', load: 'fair' }],
  hints: ['Town and fair together are too much for Main. The bank has to help.', 'Charge the bank first, with S1 open. Then set it to supply and close S1.'],
  size: { wide: [12, 5.8], tall: [6, 10.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 80, at: { wide: [1.05, 2.9], tall: [3, 0.8] } },
    { id: 'hub', kind: 'bus', label: 'Hub', at: { wide: [5.4, 2.9], tall: [3, 3.6] } },
    { id: 'solar', kind: 'renewable', label: 'Solar field', icon: 'i-lucide-sun', profile: [[0, 10]], at: { wide: [5.4, 0.9], tall: [1.1, 5.5] } },
    { id: 'bank', kind: 'store', label: 'Battery bank', capacity: 3, initial: 0.5, charging: 15, supply: 20, at: { wide: [5.4, 4.9], tall: [4.9, 5.5] } },
    { id: 'town', kind: 'load', label: 'Town', icon: 'i-lucide-building-2', demand: 30, at: { wide: [10.87, 1.6], tall: [1.1, 9.4] } },
    { id: 'fair', kind: 'load', label: 'Fair', icon: 'i-lucide-ferris-wheel', demand: 30, at: { wide: [10.87, 4.2], tall: [4.9, 9.4] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'hub', capacity: 80, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 40, closed: true } },
    { id: 'solar-feed', from: 'solar', to: 'hub', capacity: 63, via: { tall: [[1.1, 3.6]] } },
    { id: 'bank-feed', from: 'hub', to: 'bank', capacity: 63, via: { tall: [[4.9, 3.6]] } },
    { id: 'town-feed', from: 'hub', to: 'town', capacity: 63, via: { wide: [[7.4, 2.9], [7.4, 1.6]], tall: [[3, 7.2], [1.1, 7.2]] } },
    { id: 'S1', from: 'hub', to: 'fair', capacity: 63, device: { kind: 'switch', label: 'S1', closed: false }, via: { wide: [[7.4, 2.9], [7.4, 4.2]], tall: [[3, 7.2], [4.9, 7.2]] }, deviceAt: { wide: 0.7, tall: 0.86 } },
  ],
  hold: 4,
  par: 600,
  allowedTrips: 99,
}
