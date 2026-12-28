import { lineRatio, timeOf, type LoadSegment } from '../sim/engine'
import type { LevelDef, LineId, SimState } from '../sim/types'

export type { LoadSegment }

/** The lines worth watching: everything with its own protection, and cables whose limit moves */
export const watchedLines = (level: LevelDef) => level.lines.filter(l => l.device?.kind === 'breaker' || l.device?.kind === 'fuse' || l.device?.kind === 'cooler')

/** Adds the present loads; only a change starts a new segment */
export function recordLoads(history: LoadSegment[], level: LevelDef, state: SimState) {
  const now = timeOf(state)
  for (const l of watchedLines(level)) {
    const amps = Math.round(Math.abs(state.lines[l.id]!.flow))
    const open = history.findLast(s => s.line === l.id && s.end === undefined)
    const ratio = lineRatio(level, state, l.id)
    if ((open?.amps ?? 0) === amps && (!open || open.ratio === ratio)) continue
    if (open) {
      if (open.start === now) history.splice(history.indexOf(open), 1)
      else open.end = now
    }
    if (amps) history.push({ line: l.id, amps, ratio, start: now })
  }
}
