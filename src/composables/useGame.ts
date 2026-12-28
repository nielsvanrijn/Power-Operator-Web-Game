import { computed, inject, onBeforeUnmount, onScopeDispose, provide, ref, type InjectionKey } from 'vue'
import { apply, createState, DT, grade, lineRatio, oversized, step, timeOf } from '../sim/engine'
import { currentStep } from '../sim/guide'
import type { Action, LevelDef, SimEvent } from '../sim/types'
import { recordLoads, type LoadSegment } from './loadHistory'
import { describe, lineLabel, nodeLabel, type Message } from './messages'
import { progress, saveWin, startAttempt } from './progress'

export interface LogEntry extends Message { id: number, time: number }
export interface Selection { kind: 'node' | 'line', id: string }
export interface Alarm { id: string, label: string, icon: string, detail?: string, lit: boolean }

/** Longest stretch to catch up on after a stalled frame, in seconds */
const MAX_CATCH_UP = 0.25

const roundTime = (seconds: number) => Math.round(seconds * 10) / 10

export function createGame(level: LevelDef) {
  const state = ref(createState(level, 0))
  const phase = ref<'briefing' | 'running' | 'paused' | 'over'>('briefing')
  const log = ref<LogEntry[]>([])
  const selected = ref<Selection>()
  const refusal = ref<string>()
  const loads = ref<LoadSegment[]>([])
  const trips = ref<{ line: string, at: number }[]>([])
  const listeners = new Set<(e: SimEvent) => void>()
  const hands = new Set<(action: Action, ok: boolean) => void>()
  let entry = 0

  const steps = level.training?.guide ?? []
  const stepAt = ref(0)
  const lesson = computed(() => phase.value === 'running' || phase.value === 'paused' ? steps[stepAt.value] : undefined)
  const advance = (at = stepAt.value) => (stepAt.value = currentStep(steps, at, state.value, selected.value?.id))

  function report(message: Message) {
    log.value = [{ ...message, id: entry++, time: timeOf(state.value) }, ...log.value].slice(0, 40)
  }

  function flush() {
    for (const event of state.value.events.splice(0)) {
      const message = describe(level, state.value, event)
      if (message) report(message)
      if (event.type === 'trip' || event.type === 'blow') trips.value.push({ line: event.line, at: timeOf(state.value) })
      if (event.type === 'won') saveWin(level.id, grade(level, state.value).lamps, roundTime(timeOf(state.value)))
      if (event.type === 'won' || event.type === 'lost') phase.value = 'over'
      listeners.forEach(run => run(event))
    }
    recordLoads(loads.value, level, state.value)
    advance()
  }

  function act(action: Action): boolean {
    if (phase.value !== 'running' && phase.value !== 'paused') return false
    const result = apply(level, state.value, action)
    refusal.value = result.ok ? undefined : result.reason
    hands.forEach(run => run(action, result.ok))
    flush()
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
    if (phase.value !== 'running' || (lesson.value && !lesson.value.until)) return
    owed += passed * (progress.relaxed ? 0.5 : 1)
    while (owed >= DT && phase.value === 'running') {
      owed -= DT
      step(level, state.value)
      flush()
    }
  }

  function begin() {
    phase.value = 'running'
    last = performance.now()
    if (!raf) raf = requestAnimationFrame(frame)
  }

  function start() {
    state.value = createState(level, startAttempt(level.id))
    log.value = []
    loads.value = []
    trips.value = []
    selected.value = undefined
    refusal.value = undefined
    owed = 0
    advance(0)
    recordLoads(loads.value, level, state.value)
    begin()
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
    if (level.leak) {
      const water = Math.max(...Object.values(s.boxes).map(b => b.water))
      const damp = Object.values(s.boxes).some(b => b.leaking) || water > 0.02
      list.push({ id: 'water', label: 'Water', icon: 'i-lucide-droplets', detail: damp ? `${Math.round(water * 100)} % full` : undefined, lit: damp })
    }
    const battery = level.nodes.find(n => n.kind === 'load' && n.battery)
    if (battery) {
      const load = s.loads[battery.id]!
      list.push({ id: 'battery', label: 'On battery', icon: 'i-lucide-battery-warning', detail: load.supplied ? undefined : `${nodeLabel(level, battery.id)} ${Math.ceil(load.battery)} s`, lit: !load.supplied })
    }
    return list
  })

  const powered = computed(() => Object.values(state.value.sources).some(x => x.output > 0))

  return {
    level, state, phase, log, selected, refusal, alarms, powered, loads, trips,
    lesson, stepAt, steps,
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
