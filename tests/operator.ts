import { minuteOf } from '../src/sim/clock'
import { apply, createState, repairBlocker, step } from '../src/sim/engine'
import type { Action, LevelDef, SimState, StoreMode } from '../src/sim/types'

/** Steps between two presses, and before a new situation is noticed */
const HAND = 6
const EYE = 15

/** Plays a night the way a person with a plan would: one press at a time, and never at once */
export function playNight(level: LevelDef): SimState {
  const s = createState(level)
  const crew = level.nodes.find(n => n.kind === 'earth')!
  const during = (crew.kind === 'earth' && crew.during) || [0, 0] as const
  let ready = 0
  let seen = ''
  while (s.status === 'running') {
    const picture = JSON.stringify([Object.values(s.devices).map(d => d.tripped), Object.values(s.boxes).map(b => b.leaking)])
    if (picture !== seen) ready = Math.max(ready, s.tick + EYE)
    seen = picture
    if (s.tick >= ready) {
      const next = nextPress(level, s, during)
      if (next) {
        const { ok } = apply(level, s, next)
        if (!ok) throw new Error(`refused ${JSON.stringify(next)}`)
        ready = s.tick + (next.type === 'repair' ? 15 : HAND)
      }
    }
    step(level, s)
  }
  return s
}

export function nextPress(level: LevelDef, s: SimState, during: readonly [number, number]): Action | undefined {
  const now = minuteOf(level, s)
  const wet = s.boxes.X1!.leaking ? 'X1' : s.boxes.X2!.leaking ? 'X2' : undefined
  const crew = now > during[0] - 20 && now < during[1]
  const linked = !!wet && !crew
  const load = Math.max(Math.abs(s.lines.QA!.flow), Math.abs(s.lines.QB!.flow))
  const ferry = level.nodes.find(n => n.id === 'ferry')!
  const job = ferry.kind === 'load' ? ferry.jobs![0]! : undefined
  const slack = job!.to - now - (job!.minutes - s.loads.ferry!.served[0]!)
  const want: Record<string, boolean> = {
    S2: !crew, S3: linked, QA: wet !== 'X1', S1: wet !== 'X1', QB: wet !== 'X2', S4: wet !== 'X2',
    S5: !wet || slack < 30,
  }
  const order = ['S3', 'S2', 'QA', 'S1', 'QB', 'S4', 'S5']
  // Close first, so nobody goes dark in between
  for (const line of wet ? order : ['QA', 'S1', 'QB', 'S4', 'S3', 'S2', 'S5']) {
    const d = s.devices[line]!
    if (d.tripped || d.closed !== want[line]) return { type: 'toggle', line }
  }
  const side = wet === 'X1' ? 1 : 0
  if (s.selectors.J1 !== side) return { type: 'select', node: 'J1', position: side }
  const mode: StoreMode = load > 100 || (wet && s.stores.bank!.mode === 'supply') ? 'supply' : !wet && load < 70 && s.stores.bank!.charge < 38 ? 'charge' : 'rest'
  if (s.stores.bank!.mode !== mode && !(mode === 'rest' && s.stores.bank!.mode === 'charge' && !wet && load < 90)) return { type: 'mode', node: 'bank', mode }
  if (wet && !repairBlocker(level, s, wet)) return { type: 'repair', node: wet }
  return undefined
}
