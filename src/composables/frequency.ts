import { isOut, minuteOf } from '../sim/clock'
import { alone, BAND, flywheelOf, inBand, NORMAL_HZ } from '../sim/frequency'
import type { LevelDef, SimState, SourceDef } from '../sim/types'
import { timeOfDay } from './clock'

export const hzLabel = (hz: number) => `${hz.toFixed(1)} Hz`

export interface Balance {
  text: string
  /** Which way the frequency is going */
  way: 'up' | 'down' | 'level'
}

export function balanceOf(level: LevelDef, state: SimState): Balance {
  if (!alone(level, state)) return { text: 'On the grid', way: 'level' }
  const amps = Math.round(state.feeds[flywheelOf(level)!.id]!)
  return amps > 0 ? { text: `${amps} A short`, way: 'down' } : amps < 0 ? { text: `${-amps} A over`, way: 'up' } : { text: 'In balance', way: 'level' }
}

/** Minutes until the frequency leaves its band if nothing changes; 0 once it has */
export function minutesInBand(level: LevelDef, state: SimState): number {
  if (!inBand(state.hz)) return 0
  const wheel = flywheelOf(level)!
  const amps = alone(level, state) ? state.feeds[wheel.id]! : 0
  return amps ? (BAND + (state.hz - NORMAL_HZ) * Math.sign(amps)) * wheel.inertia / Math.abs(amps) : Infinity
}

/** When a source that is out by the plan comes back */
export const backAt = (level: LevelDef, state: SimState, source: SourceDef) => isOut(source, minuteOf(level, state)) ? timeOfDay(source.out![1]) : undefined
