import type { LevelDef } from '../../sim/types'

export const junctions: LevelDef = {
  id: 'junctions',
  number: 2,
  title: 'Junctions',
  tagline: 'Pick a route, avoid the crew',
  training: {
    icon: 'i-lucide-split',
    guide: [
      { target: { part: 'J1' }, title: 'A junction picks a route', text: 'It joins one cable to one of the others. The solid line on the knob shows which.' },
      { target: { part: 'works' }, title: 'Keep this one dead', text: 'A crew is working on this cable and has tied it to earth. Power here is a short circuit.' },
      { target: { part: 'J1' }, title: 'Turn the junction', text: 'Press J1 so the solid line points at the library.', until: [{ kind: 'turned', node: 'J1', position: 1 }] },
      { target: { part: 'library-feed' }, title: 'Close the switch', text: 'Q1 opens or closes a cable, nothing more. It does not protect it like a breaker does.', until: [{ kind: 'closed', line: 'library-feed' }] },
      { target: { part: 'main' }, title: 'Now the breaker', text: 'The route is ready, so switch on Main. Planning first on a dead board is always safe.', until: [{ kind: 'closed', line: 'main' }] },
      { target: { panel: 'hints' }, title: 'Stuck later on?', text: 'Hints explain a level one step at a time. They cost nothing.' },
      { target: { panel: 'order' }, title: 'Hold it stable', text: 'The library is lit. Keep it that way until the bar is full.', until: [{ kind: 'won' }] },
    ],
    learned: ['A junction joins one cable to one other', 'An earthed site has to stay dead', 'Plan on a dead board, then switch on'],
  },
  briefing: [],
  objectives: [{ kind: 'supply', load: 'library' }],
  hints: ['The solid line on J1 has to point at the library, not at the road works.', 'Close Q1, then switch on Main. If Main has tripped, press it twice.'],
  size: { wide: [10, 5.4], tall: [6, 9.4] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 100, at: { wide: [1.2, 1.6], tall: [3, 0.9] } },
    { id: 'J1', kind: 'selector', label: 'J1', common: 'main', ports: ['works-spur', 'library-feed'], portLabels: ['Road works', 'Library'], initial: 0, at: { wide: [4.8, 1.6], tall: [3, 4] } },
    { id: 'library', kind: 'load', label: 'Library', icon: 'i-lucide-library', demand: 25, at: { wide: [8.7, 1.6], tall: [1.3, 8.3] } },
    { id: 'works', kind: 'earth', label: 'Road works', at: { wide: [8.7, 4], tall: [4.7, 8.3] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'J1', capacity: 63, tone: 'blue', device: { kind: 'breaker', label: 'Main', rating: 50, closed: false } },
    { id: 'works-spur', from: 'J1', to: 'works', capacity: 63, via: { wide: [[4.8, 4]], tall: [[4.7, 4]] } },
    { id: 'library-feed', from: 'J1', to: 'library', capacity: 63, device: { kind: 'switch', label: 'Q1', closed: false }, via: { tall: [[1.3, 4]] }, deviceAt: { tall: 0.58 } },
  ],
  hold: 4,
  par: 600,
  allowedTrips: 99,
}
