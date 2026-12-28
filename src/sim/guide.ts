import type { Goal, GuideStep, SimState } from './types'

export function reached(goal: Goal, state: SimState, selected?: string): boolean {
  switch (goal.kind) {
    case 'closed': return state.devices[goal.line]!.closed
    case 'off': return !state.devices[goal.line]!.closed && !state.devices[goal.line]!.tripped
    case 'tripped': return state.devices[goal.line]!.tripped
    case 'turned': return state.selectors[goal.node] === goal.position
    case 'fused': return state.devices[goal.line]!.rating === goal.rating && !state.devices[goal.line]!.blown
    case 'selected': return selected === goal.id
    case 'inspected': return state.boxes[goal.node]!.inspected
    case 'repaired': return state.boxes[goal.node]!.repaired
    case 'won': return state.status === 'won'
  }
}

/** The step to show, from `at` on: skips what does not apply and what the player already did */
export function currentStep(steps: GuideStep[], at: number, state: SimState, selected?: string): number {
  while (at < steps.length) {
    const { when, until } = steps[at]!
    const applies = !when || reached(when, state, selected)
    if (applies && !until?.some(goal => reached(goal, state, selected))) break
    at++
  }
  return at
}
