import type { LevelDef, LossReason, SimEvent, SimState } from '../sim/types'

export type Severity = 'alarm' | 'warning' | 'good' | 'note'
export interface Message { text: string, severity: Severity }

export const nodeLabel = (level: LevelDef, id: string) => level.nodes.find(n => n.id === id)!.label

/** Name of a cable as an operator would say it: its device, or its two ends */
export function lineLabel(level: LevelDef, id: string) {
  const line = level.lines.find(l => l.id === id)!
  return line.device?.label ?? `${nodeLabel(level, line.from)}–${nodeLabel(level, line.to)}`
}

export function describe(level: LevelDef, state: SimState, event: SimEvent): Message | undefined {
  switch (event.type) {
    case 'trip':
      return { severity: 'alarm', text: `${lineLabel(level, event.line)} breaker tripped on ${event.cause === 'short' ? 'a short' : 'overload'}` }
    case 'blow':
      return { severity: 'alarm', text: `Fuse ${lineLabel(level, event.line)} blew on ${event.cause === 'short' ? 'a short' : 'overload'}` }
    case 'source-trip':
      return { severity: 'alarm', text: `${nodeLabel(level, event.node)} shut itself down` }
    case 'short': {
      const box = state.boxes[event.node]
      // Which box it is stays for the player to find out
      if (box && !box.inspected) return { severity: 'alarm', text: 'Short to earth somewhere in the ring' }
      return { severity: 'alarm', text: `Short to earth at ${nodeLabel(level, event.node)}` }
    }
    case 'smoke':
      return { severity: 'warning', text: `Cable at ${lineLabel(level, event.line)} is over capacity and smoking` }
    case 'fire':
      return { severity: 'alarm', text: `Cable at ${lineLabel(level, event.line)} is on fire` }
    case 'burnt':
      return { severity: 'alarm', text: `Cable at ${lineLabel(level, event.line)} burned through` }
    case 'damp':
      return { severity: 'warning', text: 'Damp alarm: water in one of the junction boxes' }
    case 'inspected': {
      const box = state.boxes[event.node]!
      const label = nodeLabel(level, event.node)
      return box.leaking
        ? { severity: 'warning', text: `${label} is leaking` }
        : { severity: 'good', text: `${label} is dry and sound` }
    }
    case 'dry':
      return { severity: 'good', text: 'Box pumped dry' }
    case 'repaired':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} repaired` }
    case 'supplied':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} has power` }
    case 'lost-supply':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} lost power` }
    default:
      return undefined
  }
}

export function explainLoss(level: LevelDef, loss: LossReason): { title: string, cause: string, tip: string } {
  switch (loss.kind) {
    case 'burnt':
      return {
        title: 'Cable burned through',
        cause: `The cable at ${lineLabel(level, loss.line)} carried more than it can take for too long.`,
        tip: level.fuseStock
          ? 'Compare the load with the cable rating, and fit a fuse no larger than the cable. At the first smoke, open the breaker.'
          : 'At the first smoke, close a second path beside the cable so they share the load, or open its switch.',
      }
    case 'battery':
      return {
        title: `${nodeLabel(level, loss.load)} went dark`,
        cause: 'Its backup battery ran out before power came back.',
        tip: 'Bring this load back first. The others have no deadline.',
      }
    case 'flood':
      return {
        title: `${nodeLabel(level, loss.box)} flooded`,
        cause: 'The water rose to the top because nothing was pumping.',
        tip: 'Cut the box out of the ring, then get power to the pump station from a side that still works.',
      }
    case 'fuses':
      return {
        title: 'Out of fitting fuses',
        cause: 'The fuses that are left can no longer cover every cable.',
        tip: 'Before closing the breaker, check each holder: load ≤ fuse ≤ cable.',
      }
  }
}
