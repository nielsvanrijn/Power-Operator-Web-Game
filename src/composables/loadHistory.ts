import { lineRatio, timeOf } from '../sim/engine'
import type { LevelDef, LineId, SimState } from '../sim/types'

/** A stretch of time in which a line carried the same current */
export interface LoadSegment {
  line: LineId
  amps: number
  /** Load against the tighter of cable and protection */
  ratio: number
  start: number
  /** Left out while it lasts */
  end?: number
}

/** The lines worth watching: everything with its own protection */
export const watchedLines = (level: LevelDef) => level.lines.filter(l => l.device && l.device.kind !== 'switch')

/** Adds the present loads; only a change starts a new segment */
export function recordLoads(history: LoadSegment[], level: LevelDef, state: SimState) {
  const now = timeOf(state)
  for (const l of watchedLines(level)) {
    const amps = Math.round(Math.abs(state.lines[l.id]!.flow))
    const open = history.findLast(s => s.line === l.id && s.end === undefined)
    if ((open?.amps ?? 0) === amps) continue
    if (open) {
      if (open.start === now) history.splice(history.indexOf(open), 1)
      else open.end = now
    }
    if (amps) history.push({ line: l.id, amps, ratio: lineRatio(level, state, l.id), start: now })
  }
}
