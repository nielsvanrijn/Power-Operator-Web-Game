import type { LevelDef } from '../sim/types'

export const wetFeet: LevelDef = {
  id: 'wet-feet',
  number: 3,
  title: 'Wet Feet',
  tagline: 'A leaking junction box is shorting the ring',
  prepare: 'leaks',
  briefing: [
    'A ring cable runs through three cellar boxes, so everyone can be fed from two sides. S3 is open on purpose: that is where the two halves meet.',
    'Damp has been reported in one of the boxes. Find it, cut it out of the ring, keep the pump and the hospital running from the other side, and repair it.',
  ],
  lesson: {
    title: 'Isolate, then repair',
    text: 'Water in a live box shorts the ring. Open the switches on both sides of a box to isolate it, then inspect it. The pump only drains a dead box, and only a dry box can be repaired.',
  },
  objectives: [
    { kind: 'repair' },
    { kind: 'in-service' },
    { kind: 'supply', load: 'pump' },
    { kind: 'supply', load: 'hospital' },
  ],
  hints: [
    'The breaker that trips tells you which half of the ring has the fault. Look for dripping, or open both sides of a box and inspect it.',
    'With the bad box cut out, close S3 to feed the dark side from the other half. If Box 2 is the bad one, leave S3 open and reset the breaker.',
    'The pump station has to have power before the water drops. After the repair, close the switches around the box again.',
  ],
  size: { wide: [12, 7.4], tall: [6, 10.8] },
  nodes: [
    { id: 'intake', kind: 'source', label: 'Intake', capacity: 200, at: { wide: [0.95, 3.7], tall: [3, 0.7] } },
    { id: 'ring', kind: 'bus', label: 'Ring', at: { wide: [3.9, 3.7], tall: [3, 2.6] } },
    { id: 'X1', kind: 'box', label: 'Box 1', at: { wide: [5.6, 1], tall: [1.08, 4.9] } },
    { id: 'pump', kind: 'load', label: 'Pump station', icon: 'i-lucide-waves-arrow-down', demand: 40, pumps: true, at: { wide: [9.3, 1], tall: [1.08, 7.3] } },
    { id: 'X2', kind: 'box', label: 'Box 2', at: { wide: [10.93, 3.7], tall: [3, 10] } },
    { id: 'hospital', kind: 'load', label: 'Hospital', icon: 'i-lucide-hospital', demand: 45, battery: 60, at: { wide: [9.3, 6.4], tall: [4.92, 7.3] } },
    { id: 'X3', kind: 'box', label: 'Box 3', at: { wide: [5.6, 6.4], tall: [4.92, 4.9] } },
    { id: 'control', kind: 'load', label: 'Control room', icon: 'i-lucide-monitor', demand: 10, at: { wide: [6.9, 3.7], tall: [3, 6.2] } },
  ],
  lines: [
    { id: 'main', from: 'intake', to: 'ring', capacity: 200, device: { kind: 'breaker', label: 'Main', rating: 160, closed: true } },
    { id: 'QA', from: 'ring', to: 'X1', capacity: 125, tone: 'blue', device: { kind: 'breaker', label: 'QA', rating: 100, closed: true }, via: { wide: [[3.9, 1]], tall: [[1.08, 2.6]] }, deviceAt: { wide: 0.32, tall: 0.73 } },
    { id: 'S1', from: 'X1', to: 'pump', capacity: 125, device: { kind: 'switch', label: 'S1', closed: true } },
    { id: 'S2', from: 'pump', to: 'X2', capacity: 125, device: { kind: 'switch', label: 'S2', closed: true }, via: { wide: [[10.93, 1]], tall: [[1.08, 10]] }, deviceAt: { wide: 0.66, tall: 0.29 } },
    { id: 'S3', from: 'X2', to: 'hospital', capacity: 125, device: { kind: 'switch', label: 'S3', closed: false }, via: { wide: [[10.93, 6.4]], tall: [[4.92, 10]] }, deviceAt: { wide: 0.34, tall: 0.71 } },
    { id: 'S4', from: 'X3', to: 'hospital', capacity: 125, device: { kind: 'switch', label: 'S4', closed: true } },
    { id: 'QB', from: 'ring', to: 'X3', capacity: 125, tone: 'violet', device: { kind: 'breaker', label: 'QB', rating: 100, closed: true }, via: { wide: [[3.9, 6.4]], tall: [[4.92, 2.6]] }, deviceAt: { wide: 0.32, tall: 0.73 } },
    { id: 'control-feed', from: 'ring', to: 'control', capacity: 63 },
  ],
  leak: { start: 6, boxes: ['X1', 'X3', 'X2'] },
  hold: 5,
  par: 75,
  allowedTrips: 1,
}
