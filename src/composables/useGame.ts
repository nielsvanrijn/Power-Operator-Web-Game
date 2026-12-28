import { computed, inject, onBeforeUnmount, onScopeDispose, provide, ref, type InjectionKey } from 'vue'
import { minuteOf, rateOf } from '../sim/clock'
import { coolantLasts, chillerOf } from '../sim/cooling'
import { apply, createState, DT, forecast, grade, lineRatio, oversized, step, timeOf } from '../sim/engine'
import { alone, COLLAPSE, flywheelOf, inBand, NORMAL_HZ } from '../sim/frequency'
import { currentStep } from '../sim/guide'
import { GUARD_TIME } from '../sim/joints'
import { scoreOf } from '../sim/score'
import type { Action, LevelDef, SimEvent } from '../sim/types'
import { lasting } from './clock'
import { balanceOf, hzLabel, minutesInBand } from './frequency'
import { recordLoads, watchedLines, type LoadSegment } from './loadHistory'
import { describe, lineLabel, partLabel, type Message } from './messages'
import { hasTimers, loadStatus, nextMark } from './plan'
import { progress, saveScore, saveWin, startAttempt } from './progress'

export interface LogEntry extends Message { id: number, time: number }
export interface Selection { kind: 'node' | 'line', id: string }
export interface Alarm { id: string, label: string, icon: string, detail?: string, lit: boolean }

/** Longest stretch to catch up on after a stalled frame, in seconds */
const MAX_CATCH_UP = 0.25

/** How much faster the clock runs while skipping ahead */
const HURRY = 6
/** Seconds before something happens at which that stops */
const NOTICE = 3
/** What ends it at once */
const STOPS = new Set<SimEvent['type']>(['strike', 'wave', 'trip', 'blow', 'source-trip', 'short', 'smoke', 'crew-soon', 'crew-out', 'link-out', 'strayed', 'full', 'empty', 'icing', 'frozen'])

/** Seconds of coolant from which it is a fault */
const COOLANT_LOW = 12
/** Seconds before the frequency leaves its band at which it is one */
const DRIFT_NOTICE = 5

const roundTime = (seconds: number) => Math.round(seconds * 10) / 10

export function createGame(level: LevelDef) {
  const state = ref(createState(level, 0))
  const phase = ref<'briefing' | 'running' | 'paused' | 'over'>('briefing')
  const log = ref<LogEntry[]>([])
  const selected = ref<Selection>()
  const refusal = ref<string>()
  const loads = ref<LoadSegment[]>([])
  const trips = ref<{ line: string, at: number }[]>([])
  /** What the watched lines are going to carry if the board stays as it is */
  const outlook = ref<LoadSegment[]>([])
  /** The frequency so far, and where it goes if the board stays as it is, as seconds and Hz */
  const hzTrack = ref<[number, number][]>([])
  const hzAhead = ref<[number, number][]>([])
  const wheel = flywheelOf(level)
  /** Best score for this night before the run that just ended */
  const bestBefore = ref<number>()
  const hurry = ref(false)
  const byTimer = hasTimers(level)
  const watched = watchedLines(level).map(l => l.id)
  const listeners = new Set<(e: SimEvent) => void>()
  const hands = new Set<(action: Action, ok: boolean) => void>()
  let entry = 0

  const steps = level.training?.guide ?? []
  const stepAt = ref(0)
  const lesson = computed(() => phase.value === 'running' || phase.value === 'paused' ? steps[stepAt.value] : undefined)
  const advance = (at = stepAt.value) => (stepAt.value = currentStep(level, at, state.value, selected.value?.id))

  function report(message: Message) {
    log.value = [{ ...message, id: entry++, time: timeOf(state.value) }, ...log.value].slice(0, 40)
  }

  const lookAhead = () => {
    if (!level.clock) return
    const track: [number, number][] = []
    outlook.value = forecast(level, JSON.parse(JSON.stringify(state.value)) as typeof state.value, watched, (s) => {
      const last = track.at(-1)
      if (wheel && !(last && Math.abs(last[1] - NORMAL_HZ) >= COLLAPSE)) track.push([timeOf(s), s.hz])
    })
    hzAhead.value = track
  }

  function flush() {
    const changed = state.value.events.length > 0
    for (const event of state.value.events.splice(0)) {
      const message = describe(level, state.value, event)
      if (message) report(message)
      if (event.type === 'trip' || event.type === 'blow') trips.value.push({ line: event.line, at: timeOf(state.value) })
      if (event.type === 'won') saveWin(level.id, grade(level, state.value).lamps, roundTime(timeOf(state.value)))
      if (event.type === 'won' || event.type === 'lost') {
        phase.value = 'over'
        if (level.night) bestBefore.value = saveScore(level.night.number, scoreOf(level, state.value).total)
      }
      listeners.forEach(run => run(event))
    }
    recordLoads(loads.value, level, state.value)
    if (wheel && state.value.tick % 5 === 0) hzTrack.value.push([timeOf(state.value), state.value.hz])
    if (changed) lookAhead()
    advance()
  }

  function act(action: Action): boolean {
    if (phase.value !== 'running' && phase.value !== 'paused') return false
    const result = apply(level, state.value, action)
    refusal.value = result.ok ? undefined : result.reason
    hands.forEach(run => run(action, result.ok))
    hurry.value = false
    flush()
    lookAhead()
    return result.ok
  }

  let raf = 0
  let last = 0
  let owed = 0
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const passed = Math.min(MAX_CATCH_UP, (now - last) / 1000)
    last = now
    // The clock waits while the guide explains something
    if (phase.value !== 'running' || (lesson.value && (!lesson.value.until || lesson.value.still))) return
    owed += passed * (hurry.value ? HURRY : progress.relaxed ? 0.5 : 1)
    while (owed >= DT && phase.value === 'running') {
      owed -= DT
      const before = nextMark(level, state.value)
      step(level, state.value)
      const { events } = state.value
      if (hurry.value && (events.some(e => STOPS.has(e.type) || (e.type === 'served' && !byTimer)) || (!byTimer && before && crossed(before.at - NOTICE)))) hurry.value = false
      flush()
      if (!hurry.value) owed = Math.min(owed, DT)
    }
  }

  const crossed = (at: number) => at <= timeOf(state.value) && at > timeOf(state.value) - DT

  function begin() {
    phase.value = 'running'
    last = performance.now()
    if (!raf) raf = requestAnimationFrame(frame)
  }

  function start() {
    // A plan that almost worked is worth keeping
    const programmed = Object.entries(state.value.devices).flatMap(([line, d]) => d.from === undefined ? [] : [{ line, from: d.from }])
    state.value = createState(level, startAttempt(level.id))
    programmed.forEach(p => apply(level, state.value, { type: 'program', ...p }))
    state.value.events = []
    hurry.value = false
    log.value = []
    loads.value = []
    trips.value = []
    hzTrack.value = [[0, state.value.hz]]
    selected.value = undefined
    refusal.value = undefined
    owed = 0
    advance(0)
    recordLoads(loads.value, level, state.value)
    lookAhead()
    if (level.planFirst) phase.value = 'paused'
    else begin()
  }

  function togglePause() {
    if (phase.value === 'running') phase.value = 'paused'
    else if (phase.value === 'paused') begin()
  }

  function select(selection: Selection | undefined) {
    selected.value = selection
    refusal.value = undefined
    advance()
  }

  onScopeDispose(() => cancelAnimationFrame(raf))

  const has = (test: (id: string) => boolean) => level.lines.filter(l => test(l.id)).map(l => lineLabel(level, l.id)).join(', ') || undefined

  /** One entry per kind of trouble this level can have */
  const alarms = computed<Alarm[]>(() => {
    const s = state.value
    const tripped = has(id => !!s.devices[id]?.tripped)
    const blown = has(id => !!s.devices[id]?.blown)
    const over = has(id => lineRatio(level, s, id) > 1.000001)
    const large = has(id => oversized(level, s, id))
    const list: Alarm[] = [
      { id: 'trip', label: 'Trip', icon: 'i-lucide-zap-off', detail: tripped, lit: !!tripped },
      { id: 'overload', label: 'Overload', icon: 'i-lucide-gauge', detail: over, lit: !!over },
    ]
    if (level.fuseStock) {
      list.push(
        { id: 'fuse', label: 'Fuse blown', icon: 'i-lucide-unplug', detail: blown, lit: !!blown },
        { id: 'large', label: 'Fuse too large', icon: 'i-lucide-ruler', detail: large, lit: !!large },
      )
    }
    if (level.leak || level.waves) {
      const known = level.nodes.filter(n => s.boxes[n.id]?.inspected && s.boxes[n.id]!.water > 0.02)
      const water = Math.max(...Object.values(s.boxes).map(b => b.water))
      const damp = Object.values(s.boxes).some(b => b.leaking) || water > 0.02
      list.push({ id: 'water', label: 'Water', icon: 'i-lucide-droplets', detail: !damp ? undefined : level.waves ? known.map(n => `${n.label} ${Math.round(s.boxes[n.id]!.water * 100)} %`).join(', ') : `${Math.round(water * 100)} % full`, lit: damp })
    }
    if (level.loose) {
      const heard = level.lines.filter(l => s.devices[l.id]?.arc)
      list.push({ id: 'arc', label: 'Arc', icon: 'i-lucide-audio-waveform', detail: heard.map(l => `on ${lineLabel(level, l.id)}, trips in ${Math.ceil(GUARD_TIME - s.devices[l.id]!.arc!)} s`).join(', '), lit: heard.length > 0 })
    }
    const jackets = level.lines.flatMap(l => l.device?.kind === 'cooler' ? [{ part: partLabel(level, l.device.ices), ...s.jackets[l.id]! }] : [])
    const tank = chillerOf(level)
    if (tank) {
      const icy = jackets.filter(j => j.ice >= 0.05)
      list.push({ id: 'ice', label: 'Ice', icon: 'i-lucide-snowflake', detail: icy.map(j => `${j.part} ${j.frozen ? 'frozen' : `${Math.round(j.ice * 100)} %`}`).join(', '), lit: icy.length > 0 })
      const left = coolantLasts(level, s)
      const none = !s.stores[tank.id]!.charge && jackets.some(j => j.cooling > 0)
      list.push({ id: 'coolant', label: 'Coolant', icon: 'i-lucide-thermometer-snowflake', detail: none ? 'used up' : `${lasting(level, left)} left`, lit: none || left < COOLANT_LOW })
    }
    if (wheel) {
      const { way } = balanceOf(level, s)
      list.push({ id: 'hz', label: 'Frequency', icon: 'i-lucide-activity', detail: `${hzLabel(s.hz)}${way === 'level' ? '' : way === 'up' ? ', rising' : ', falling'}`, lit: !inBand(s.hz) || minutesInBand(level, s) < DRIFT_NOTICE * rateOf(level) })
    }
    const dark = level.nodes.filter(n => n.kind === 'load' && n.battery && !s.loads[n.id]!.supplied).sort((a, b) => s.loads[a.id]!.battery - s.loads[b.id]!.battery)
    list.push({ id: 'battery', label: 'On battery', icon: 'i-lucide-battery-warning', detail: dark.map(n => `${n.label} ${lasting(level, s.loads[n.id]!.battery)}`).join(', '), lit: dark.length > 0 })
    const waiting = level.nodes.flatMap((n) => {
      if (n.kind !== 'load' || !n.jobs || loadStatus(level, s, n).tone !== 'warn' || s.loads[n.id]!.supplied) return []
      const minute = minuteOf(level, s)
      const i = n.jobs.findIndex(j => j.from <= minute && minute < j.to)
      const slack = n.jobs[i]!.to - minute - (n.jobs[i]!.minutes - s.loads[n.id]!.served[i]!)
      return [`${n.label}, ${Math.floor(slack)} min to spare`]
    })
    list.push({ id: 'waiting', label: 'Waiting', icon: 'i-lucide-hourglass', detail: waiting.join(', '), lit: waiting.length > 0 })
    return list
  })

  const powered = computed(() => Object.values(state.value.sources).some(x => x.output > 0) || alone(level, state.value))

  return {
    level, state, phase, log, selected, refusal, alarms, powered, loads, trips,
    lesson, stepAt, steps, outlook, hurry, hzTrack, hzAhead, bestBefore,
    /** Runs the clock fast until something needs attention */
    skip() {
      hurry.value = !hurry.value
      if (hurry.value && phase.value === 'paused') begin()
    },
    nextStep: () => advance(stepAt.value + 1),
    endGuide: () => (stepAt.value = steps.length),
    act, start, togglePause, select, report,
    on(run: (e: SimEvent) => void) {
      listeners.add(run)
      return () => listeners.delete(run)
    },
    /** Runs right after the player did something, before the events it caused */
    onAction(run: (action: Action, ok: boolean) => void) {
      hands.add(run)
      return () => hands.delete(run)
    },
  }
}

export type Game = ReturnType<typeof createGame>
const key: InjectionKey<Game> = Symbol('game')

export const provideGame = (game: Game) => provide(key, game)
export const useGame = () => inject(key)!

/** Runs for every simulation event while the component is mounted */
export function useGameEvent(run: (e: SimEvent) => void) {
  onBeforeUnmount(useGame().on(run))
}
