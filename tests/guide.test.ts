import { describe, expect, it } from 'vitest'
import { TRAINING } from '../src/levels'
import { apply, createState, step } from '../src/sim/engine'
import { currentStep, reached } from '../src/sim/guide'
import type { Goal, GuideStep, LevelDef, SimState } from '../src/sim/types'

/** Does what a step asks for, the way a player would; returns the part it selects */
function follow(level: LevelDef, state: SimState, goal: Goal): string | undefined {
  const wait = (until: () => boolean) => {
    for (let i = 0; i < 1200 && state.status === 'running' && !until(); i++) step(level, state)
  }
  switch (goal.kind) {
    case 'closed':
    case 'off':
      // A tripped breaker takes one press more
      if (goal.kind === 'closed' && state.devices[goal.line]!.tripped) apply(level, state, { type: 'toggle', line: goal.line })
      apply(level, state, { type: 'toggle', line: goal.line })
      return goal.line
    case 'turned': apply(level, state, { type: 'select', node: goal.node, position: goal.position }); return goal.node
    case 'fused': apply(level, state, { type: 'fuse', line: goal.line, rating: goal.rating }); return goal.line
    case 'selected': return goal.id
    case 'inspected': apply(level, state, { type: 'inspect', node: goal.node }); return goal.node
    case 'repaired': wait(() => apply(level, state, { type: 'repair', node: goal.node }).ok); return goal.node
    case 'hosed': apply(level, state, { type: 'hose', node: goal.node }); return goal.node
    case 'mode': apply(level, state, { type: 'mode', node: goal.node, mode: goal.mode }); return goal.node
    case 'cooled': apply(level, state, { type: 'cool', line: goal.line, cooling: goal.cooling }); return goal.line
    case 'testing': apply(level, state, { type: 'test', node: goal.node, on: goal.on }); return goal.node
    case 'apart': apply(level, state, { type: 'program', line: goal.lines[1], from: 24 * 60 }); return
    default: wait(() => reached(goal, level, state))
  }
}

describe.each(TRAINING.map(l => [l.title, l] as const))('guide of %s', (_, level) => {
  const steps = level.training!.guide

  it('leads to a win, one step at a time', () => {
    const state = createState(level)
    let at = currentStep(level, 0, state)
    for (let turns = 0; at < steps.length && turns < 40; turns++) {
      const { until, title } = steps[at]!
      const selected = until && follow(level, state, until[0]!)
      const now = currentStep(level, until ? at : at + 1, state, selected)
      expect(now, `"${title}" does not lead on`).toBeGreaterThan(at)
      at = now
    }
    expect(state.status).toBe('won')
  })

  it('points only at things that exist', () => {
    const parts = [...level.nodes.map(n => n.id), ...level.lines.filter(l => l.device).map(l => l.id)]
    for (const { target } of steps) {
      if ('part' in target) expect(parts).toContain(target.part)
      if ('meter' in target) expect(level.lines.find(l => l.id === target.meter)?.meterAt).toBeDefined()
    }
  })
})

describe('currentStep', () => {
  const [level] = TRAINING as [LevelDef]
  const closed: Goal = { kind: 'closed', line: 'main' }
  const base = { title: '', text: '', target: { part: 'main' } }

  it('skips what is already done and what does not apply', () => {
    const steps: GuideStep[] = [{ ...base, until: [closed] }, { ...base, when: { kind: 'tripped', line: 'main' } }, base]
    const guided = { ...level, training: { ...level.training!, guide: steps } }
    const state = createState(level)
    expect(currentStep(guided, 0, state)).toBe(0)
    apply(level, state, { type: 'toggle', line: 'main' })
    expect(currentStep(guided, 0, state)).toBe(2)
    expect(currentStep(guided, 3, state)).toBe(3)
  })
})
