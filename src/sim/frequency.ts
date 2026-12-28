import type { FlywheelDef, LevelDef, SimState } from './types'

export const NORMAL_HZ = 50
/** Further off than this is a fault */
export const BAND = 1
/** This far off, everything shuts itself down */
export const COLLAPSE = 2
/** Hz per second towards 50 while a source leads */
const PULL = 0.5

export const flywheelOf = (level: LevelDef) => level.nodes.find((n): n is FlywheelDef => n.kind === 'flywheel')

export const inBand = (hz: number) => Math.abs(hz - NORMAL_HZ) <= BAND + 1e-6

/** Whether the flywheel is on its own, without a source to lead it */
export const alone = (level: LevelDef, state: SimState) => !!flywheelOf(level) && !state.led

/** A shortage slows the wheel down and a surplus speeds it up */
export function spin(level: LevelDef, state: SimState, seconds: number, minutes: number) {
  const wheel = flywheelOf(level)
  if (!wheel) return
  const off = state.hz - NORMAL_HZ
  const next = alone(level, state) ? off - state.feeds[wheel.id]! * minutes / wheel.inertia : Math.sign(off) * Math.max(0, Math.abs(off) - PULL * seconds)
  state.hz = NORMAL_HZ + Math.max(-COLLAPSE, Math.min(COLLAPSE, Math.round(next * 1e6) / 1e6))
}
