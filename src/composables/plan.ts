import { demandOf, jobNow, minuteOf, secondsAt, timeOf } from '../sim/clock'
import type { LevelDef, LoadDef, SimState } from '../sim/types'
import { lasting, timeOfDay } from './clock'

export interface Mark {
  /** In seconds, like the shift itself */
  at: number
  text: string
}

export const hasTimers = (level: LevelDef) => level.lines.some(l => l.device?.kind === 'timer')
export const timerOf = (level: LevelDef, load: string) => level.lines.find(l => l.to === load && l.device?.kind === 'timer')

/** Everything the clock is going to bring, in order */
export function marksOf(level: LevelDef, state: SimState): Mark[] {
  if (!level.clock) return []
  const marks: { minute: number, text: string }[] = [{ minute: level.clock.end, text: 'Shift ends' }]
  const label = (id: string) => level.nodes.find(n => n.id === id)!.label
  for (const l of level.lines) if (l.device?.kind === 'timer') marks.push({ minute: state.devices[l.id]!.from!, text: `${label(l.to)} starts` })
  for (const n of level.nodes) {
    if (n.kind === 'load' && !timerOf(level, n.id)) n.jobs?.forEach(j => marks.push({ minute: j.from, text: `${n.label} arrives` }))
    if (n.kind === 'earth' && n.during) marks.push({ minute: n.during[0], text: `${n.label} starts` }, { minute: n.during[1], text: `${n.label} leaves` })
    if (n.kind === 'source' && n.out) marks.push({ minute: n.out[0], text: `${n.label} goes out` }, { minute: n.out[1], text: `${n.label} is back` })
    if ('profile' in n) n.profile?.slice(1).forEach(([minute, amps]) => marks.push({ minute, text: `${n.label} goes to ${amps} A` }))
  }
  if (level.storm?.during) marks.push({ minute: level.storm.during[0], text: 'Storm arrives' }, { minute: level.storm.during[1], text: 'Storm is over' })
  if (level.waves?.during) marks.push({ minute: level.waves.during[0], text: 'High water' }, { minute: level.waves.during[1], text: 'Water goes down' })
  return marks.map(m => ({ at: secondsAt(level, m.minute), text: m.text })).sort((a, b) => a.at - b.at)
}

export const nextMark = (level: LevelDef, state: SimState) => marksOf(level, state).find(m => m.at > timeOf(state) + 1e-6)

export interface LoadStatus {
  /** For a wide card and for a narrow one */
  text: string
  short: string
  tone?: 'warn'
  /** Whether it is getting power it needs */
  on: boolean
}

export function loadStatus(level: LevelDef, state: SimState, node: LoadDef): LoadStatus {
  const load = state.loads[node.id]!
  const amps = Math.round(demandOf(level, state, node))
  if (node.bank) {
    const text = !load.on ? 'Off' : load.supplied ? `${amps} A · On` : 'No power'
    return { text, short: text, on: !!load.on && load.supplied }
  }
  if (load.supplied && load.starting > 0) return { text: `${amps} A start`, short: 'Starting', tone: 'warn', on: true }
  if (node.jobs) {
    const minute = minuteOf(level, state)
    const i = jobNow(node, state, minute)
    if (i >= 0) {
      const share = `${Math.floor(load.served[i]! / node.jobs[i]!.minutes * 100)} %`
      if (load.supplied) return { text: `${amps} A · ${share}`, short: `${share} done`, on: true }
      return timerOf(level, node.id) ? { text: `${amps} A · Planned`, short: 'Planned', on: false } : { text: `${amps} A · Waiting`, short: 'Waiting', tone: 'warn', on: false }
    }
    const next = node.jobs.find(j => j.from > minute)
    return next && !timerOf(level, node.id)
      ? { text: `Due ${timeOfDay(next.from)}`, short: `Due ${timeOfDay(next.from)}`, on: false }
      : { text: next ? `${node.demand} A · Planned` : 'Done', short: next ? 'Planned' : 'Done', on: false }
  }
  if (load.supplied) return { text: `${amps} A · On`, short: 'Power on', on: true }
  if (node.battery) return { text: `${lasting(level, load.battery)} left`, short: `${lasting(level, load.battery)} left`, tone: 'warn', on: false }
  return { text: `${amps} A · Off`, short: 'No power', on: false }
}
