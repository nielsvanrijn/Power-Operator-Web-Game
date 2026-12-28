import { minuteAt, rateOf } from '../sim/clock'
import type { LevelDef } from '../sim/types'

/** 75.3 → 1:15 */
export function clock(seconds: number) {
  const s = Math.floor(seconds + 1e-6)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 1034 → 1,034 */
export const points = (n: number) => n.toLocaleString('en-US')

/** Minutes since midnight → 09:05, going round after a day */
export function timeOfDay(minute: number) {
  const m = Math.floor(minute + 1e-6) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** A moment in the shift as its own clock shows it */
export const stamp = (level: LevelDef, seconds: number) => level.clock ? timeOfDay(minuteAt(level, seconds)) : clock(seconds)

/** A length of time in the unit the player sees passing */
export const lasting = (level: LevelDef, seconds: number) => level.clock ? `${Math.ceil(seconds * rateOf(level) - 1e-6)} min` : `${Math.ceil(seconds - 1e-6)} s`

/** 135 → 2 h 15, 45 → 45 min */
export function minutesLabel(minutes: number) {
  const m = Math.max(0, Math.round(minutes))
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`
}
