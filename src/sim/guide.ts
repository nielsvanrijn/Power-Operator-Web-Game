import { minuteOf } from './clock'
import { isFrozen } from './cooling'
import type { Goal, GuideStep, LevelDef, SimState } from './types'

export function reached(goal: Goal, level: LevelDef, state: SimState, selected?: string): boolean {
  switch (goal.kind) {
    case 'closed': return state.devices[goal.line]!.closed
    case 'off': return !state.devices[goal.line]!.closed && !state.devices[goal.line]!.tripped
    case 'tripped': return state.devices[goal.line]!.tripped
    case 'turned': return state.selectors[goal.node] === goal.position
    case 'fused': return state.devices[goal.line]!.rating === goal.rating && !state.devices[goal.line]!.blown
    case 'blown': return state.devices[goal.line]!.blown
    case 'selected': return selected === goal.id
    case 'inspected': return state.boxes[goal.node]!.inspected
    case 'repaired': return (state.boxes[goal.node]?.repaired ?? state.joints[goal.node]!.replaced)
    case 'sound': return state.joints[goal.node]!.sound
    case 'testing': return !!state.loads[goal.node]!.on === goal.on
    case 'hosed': return state.hose === goal.node
    case 'cooled': return state.jackets[goal.line]!.cooling === goal.cooling
    case 'frozen': return isFrozen(level, state, goal.part)
    case 'thawed': return !isFrozen(level, state, goal.part)
    case 'mode': return state.stores[goal.node]!.mode === goal.mode
    case 'charged': return state.stores[goal.node]!.charge >= goal.amount
    case 'frequency': return state.hz >= (goal.above ?? 0) && state.hz <= (goal.below ?? Infinity)
    case 'served': {
      const node = level.nodes.find(n => n.id === goal.node)!
      return node.kind === 'load' && node.jobs!.every((j, i) => state.loads[node.id]!.served[i]! >= j.minutes)
    }
    case 'running': return state.loads[goal.node]!.supplied && state.loads[goal.node]!.starting === 0
    case 'apart': {
      const [a, b] = goal.lines.map((id) => {
        const { device } = level.lines.find(l => l.id === id)!
        const from = state.devices[id]!.from!
        return [from, from + (device?.kind === 'timer' ? device.minutes : 0)] as const
      })
      return a![1] <= b![0] || b![1] <= a![0]
    }
    case 'reached': return minuteOf(level, state) >= goal.minute
    case 'started': return state.tick > 0
    case 'won': return state.status === 'won'
  }
}

/** The step to show, from `at` on: skips what does not apply and what the player already did */
export function currentStep(level: LevelDef, at: number, state: SimState, selected?: string): number {
  const steps: GuideStep[] = level.training?.guide ?? []
  while (at < steps.length) {
    const { when, until } = steps[at]!
    const applies = !when || reached(when, level, state, selected)
    if (applies && !until?.some(goal => reached(goal, level, state, selected))) break
    at++
  }
  return at
}
