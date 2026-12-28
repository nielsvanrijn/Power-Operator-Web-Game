import type { LevelDef, LossReason, SimEvent, SimState } from '../sim/types'
import { hasTimers, timerOf } from './plan'

export type Severity = 'alarm' | 'warning' | 'good' | 'note'
export interface Message { text: string, severity: Severity }

export const nodeLabel = (level: LevelDef, id: string) => level.nodes.find(n => n.id === id)!.label

/** Name of a cable as an operator would say it: its device, or its two ends */
export function lineLabel(level: LevelDef, id: string) {
  const line = level.lines.find(l => l.id === id)!
  return line.device?.label ?? `${nodeLabel(level, line.from)}–${nodeLabel(level, line.to)}`
}

/** Name of a switch or a junction, whichever has this id */
export const partLabel = (level: LevelDef, id: string) => level.lines.find(l => l.id === id)?.device?.label ?? nodeLabel(level, id)

export function describe(level: LevelDef, state: SimState, event: SimEvent): Message | undefined {
  switch (event.type) {
    case 'trip':
      return { severity: 'alarm', text: `${lineLabel(level, event.line)} breaker tripped on ${{ short: 'a short', overload: 'overload', arc: 'an arc' }[event.cause]}` }
    case 'blow':
      return { severity: 'alarm', text: `Fuse ${lineLabel(level, event.line)} blew on ${event.cause === 'short' ? 'a short' : 'overload'}` }
    case 'source-trip':
      return { severity: 'alarm', text: `${nodeLabel(level, event.node)} shut itself down` }
    case 'strike':
      return { severity: 'warning', text: `A branch came down at ${nodeLabel(level, event.node)}` }
    case 'short': {
      if (level.storm) return undefined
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
    case 'wave':
      return { severity: 'warning', text: `A wave broke over ${nodeLabel(level, event.node)}, and it is leaking` }
    case 'inspected': {
      const box = state.boxes[event.node]!
      const label = nodeLabel(level, event.node)
      return box.leaking
        ? { severity: 'warning', text: `${label} is leaking` }
        : { severity: 'good', text: `${label} is dry and sound` }
    }
    case 'dry':
      return { severity: 'good', text: `${state.boxes[event.node]!.inspected ? nodeLabel(level, event.node) : 'Box'} pumped dry` }
    case 'repaired':
      return { severity: 'good', text: state.joints[event.node] ? `${nodeLabel(level, event.node)} was loose, and has a new clamp` : `${nodeLabel(level, event.node)} repaired` }
    case 'arcing':
      return { severity: 'alarm', text: `${lineLabel(level, event.line)} hears an arc on its feeder` }
    case 'sound':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} stays silent under load, it is sound` }
    case 'wasted':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} was sound, that clamp is wasted` }
    case 'supplied':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} has power` }
    case 'lost-supply':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} lost power` }
    case 'arrived':
      // Behind a timer it only means that the hours begin
      return timerOf(level, event.node) ? undefined : { severity: 'note', text: `${nodeLabel(level, event.node)} is here and wants power` }
    case 'served':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} has all it needs` }
    case 'crew-soon':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} is about to start. Is its cable dead?` }
    case 'crew-in':
      return { severity: 'note', text: `${nodeLabel(level, event.node)} is at work, cable earthed` }
    case 'crew-out':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} is gone, cable free` }
    case 'changed': {
      const node = level.nodes.find(n => n.id === event.node)!
      return { severity: 'note', text: node.kind === 'renewable' ? `${node.label} now gives ${event.amps} A` : `${node.label} now needs ${event.amps} A` }
    }
    case 'starting':
      return { severity: 'note', text: `${nodeLabel(level, event.node)} is starting its motor` }
    case 'full':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} is full` }
    case 'empty':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} is empty` }
    case 'link-out':
      return { severity: 'warning', text: `${nodeLabel(level, event.node)} is out, the grid runs on its own` }
    case 'link-back':
      return { severity: 'good', text: `${nodeLabel(level, event.node)} is back` }
    case 'strayed':
      return { severity: 'alarm', text: state.hz < 50 ? 'Frequency below 49 Hz, more is used than made' : 'Frequency above 51 Hz, more is made than used' }
    case 'steady':
      return { severity: 'good', text: 'Frequency back between 49 and 51 Hz' }
    case 'icing':
      return { severity: 'warning', text: `Ice is creeping to ${partLabel(level, event.part)}` }
    case 'frozen':
      return { severity: 'alarm', text: `${partLabel(level, event.part)} is frozen solid` }
    case 'thawed':
      return { severity: 'good', text: `${partLabel(level, event.part)} moves again` }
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
        tip: level.lines.find(l => l.id === loss.line)?.device?.kind === 'cooler'
          ? 'Set the jacket to full when the load comes, and have enough coolant by then. The cold store makes it while its feeder has room.'
          : level.fuseStock
          ? 'Compare the load with the cable rating, and fit a fuse no larger than the cable. At the first smoke, open the breaker.'
          : 'At the first smoke, close a second path beside the cable so they share the load, or open its switch.',
      }
    case 'battery':
      return {
        title: `${nodeLabel(level, loss.load)} went dark`,
        cause: 'It was without power for longer than it can take.',
        tip: level.night
          ? 'It has 45 minutes. Switch its breaker back on first, or turn J1 to the side that still has power.'
          : level.waves
          ? 'The generator keeps one customer going. Repair the box of whoever is still dark, and turn the junction before a battery runs out.'
          : level.nodes.filter(n => n.kind === 'load' && n.battery).length > 1
          ? 'More than one customer has a deadline here. Clear what tripped first, then switch on again.'
          : 'Bring this load back first. The others have no deadline.',
      }
    case 'flood':
      return {
        title: `${nodeLabel(level, loss.box)} flooded`,
        cause: level.waves ? 'The water rose to the top before the pump got to it.' : 'The water rose to the top because nothing was pumping.',
        tip: level.waves
          ? 'A dead box fills five times as slowly. Cut off every wet box first, then make sure the pump station has power.'
          : 'Cut the box out of the ring, then get power to the pump station from a side that still works.',
      }
    case 'missed':
      return {
        title: `${nodeLabel(level, loss.load)} ran out of time`,
        cause: 'The time it had left was too short for the power it still needed.',
        tip: hasTimers(level)
          ? 'A trip stops everything behind it. Move the bars until nothing in the load below them is hatched.'
          : 'In the plan, a bar is the time someone is here. They can wait a little, but only as long as the job still fits.',
      }
    case 'frequency':
      return loss.low
        ? {
            title: 'The frequency collapsed',
            cause: 'More was used than made, until the flywheel had slowed to 48 Hz and everything shut itself down.',
            tip: 'Look in the plan for the next drop in wind. Have the battery supplying by then, and switch off what can wait.',
          }
        : {
            title: 'The frequency ran away',
            cause: 'More was made than used, until the flywheel had reached 52 Hz and everything shut itself down.',
            tip: 'Give a surplus somewhere to go: charge the battery, or switch on work that has to be done anyway. As a last resort, cut off the wind.',
          }
    case 'clamps':
      return {
        title: 'Out of clamps',
        cause: 'Too many clamps went on sound joints. There are not enough left for the loose ones.',
        tip: 'Test before you repair: a joint that carries 40 A in silence is sound. Go on until only one is left that can have made the arc.',
      }
    case 'fuses':
      return {
        title: 'Out of fitting fuses',
        cause: 'The fuses that are left can no longer cover every cable.',
        tip: level.storm
          ? 'Every branch costs one fuse, or two when a street fuse is as large as its feeder. Keep the one near the customer smaller.'
          : 'Before closing the breaker, check each holder: load ≤ fuse ≤ cable.',
      }
  }
}
