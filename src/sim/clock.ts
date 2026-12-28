import type { ClockDef, LevelDef, LoadDef, Profile, SimState, SourceDef } from './types'

/** Seconds per step */
export const DT = 0.1

const NO_CLOCK: ClockDef = { start: 0, end: 0, rate: 1 }
const clockOf = (level: LevelDef) => level.clock ?? NO_CLOCK
const tidy = (v: number) => Math.round(v * 1e4) / 1e4

export const timeOf = (state: SimState) => state.tick * DT

/** Minutes on the shift clock that pass in a second; without a clock a second counts as a minute */
export const rateOf = (level: LevelDef) => clockOf(level).rate

/** Minutes since midnight; runs on past 1440 in a night shift */
export const minuteAt = (level: LevelDef, seconds: number) => tidy(clockOf(level).start + seconds * rateOf(level))
export const minuteOf = (level: LevelDef, state: SimState) => minuteAt(level, timeOf(state))
export const secondsAt = (level: LevelDef, minute: number) => (minute - clockOf(level).start) / rateOf(level)

export function valueAt(profile: Profile, minute: number): number {
  return (profile.findLast(([from]) => from <= minute) ?? profile[0])![1]
}

export const within = ([from, to]: readonly [number, number], minute: number) => from <= minute && minute < to

/** Whether a source is out by the plan */
export const isOut = (source: SourceDef, minute: number) => !!source.out && within(source.out, minute)

/** The job a load is here for right now, as an index; -1 if there is none or it is finished */
export function jobNow(load: LoadDef, state: SimState, minute: number): number {
  return (load.jobs ?? []).findIndex((job, i) => within([job.from, job.to], minute) && state.loads[load.id]!.served[i]! < job.minutes)
}

/** Amps a load draws while it is connected */
export function demandOf(level: LevelDef, state: SimState, load: LoadDef): number {
  const minute = minuteOf(level, state)
  if (load.bank && !state.loads[load.id]!.on) return 0
  if (load.motor && state.loads[load.id]!.starting > 0) return load.motor.amps
  if (load.jobs) return jobNow(load, state, minute) >= 0 ? load.demand : 0
  return load.profile ? valueAt(load.profile, minute) : load.demand
}
