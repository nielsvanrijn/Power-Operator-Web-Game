<script setup lang="ts">
import { computed, ref } from 'vue'
import { minutesLabel, timeOfDay } from '../composables/clock'
import { toneColor } from '../composables/parts'
import { timerOf } from '../composables/plan'
import { useGame } from '../composables/useGame'
import { minuteOf, secondsAt, timeOf } from '../sim/clock'
import { traceFeeds } from '../sim/feed'
import type { Profile } from '../sim/types'

const props = defineProps<{ width: number, x: (seconds: number) => number }>()

const { level, state, phase, act, select } = useGame()

/** Minutes a timer moves at a time */
const SNAP = 15
const clockDef = level.clock!
const many = !!level.night || !level.storm && level.nodes.filter(n => 'jobs' in n || 'profile' in n || 'during' in n || 'out' in n).length > 4
const LANE = many ? 23 : 27

const at = (minute: number) => props.x(secondsAt(level, minute))
const now = computed(() => minuteOf(level, state.value))
const home = traceFeeds(level).nodes
const feeds = computed(() => traceFeeds(level, state.value).nodes)
const colorOf = (id: string) => toneColor(feeds.value.get(id) ?? home.get(id))

interface Bar {
  key: string
  from: number
  to: number
  /** 0–1 */
  share: number
  text: string
  state: 'ahead' | 'waiting' | 'running' | 'done'
}
interface Lane {
  id: string
  label: string
  icon: string
  color: string
  crew?: boolean
  /** What it is doing once it is here */
  busy?: string
  bars: Bar[]
  /** The hours a timer may use */
  hours?: readonly [number, number]
  timer?: string
  steps?: { area: string, line: string, labels: { x: number, y: number, text: string }[] }
}

/** A demand or forecast by the clock, as a stepped outline */
function stepsOf(profile: Profile) {
  const top = Math.max(...profile.map(p => p[1]))
  const y = (amps: number) => LANE - 4 - amps / top * (LANE - 11)
  const list = profile.map(([from, amps], i) => ({ x0: at(from), x1: at(profile[i + 1]?.[0] ?? clockDef.end), amps }))
  const line = list.map((s, i) => `${i ? 'V' : `M${s.x0} `}${y(s.amps)}H${s.x1}`).join('')
  return { line, area: `${line}V${LANE - 4}H${list[0]!.x0}Z`, labels: list.filter(s => s.x1 - s.x0 > 32).map(s => ({ x: s.x0 + 5, y: y(s.amps) < LANE / 2 ? y(s.amps) + 12 : y(s.amps) - 4, text: `${s.amps} A` })) }
}

/** Span of a crew or a storm */
function visit(id: string, label: string, icon: string, text: string, busy: string, [from, to]: readonly [number, number]): Lane {
  const phaseNow = now.value < from ? 'ahead' : now.value < to ? 'running' : 'done'
  return { id, label, icon, color: 'var(--ui-error)', crew: true, busy, bars: [{ key: id, from, to, share: 0, text, state: phaseNow }] }
}

const lanes = computed<Lane[]>(() => [...level.storm?.during ? [visit('storm', 'Storm', 'i-lucide-cloud-lightning', 'Branches may fall', 'here now', level.storm.during)] : [], ...level.waves?.during ? [visit('tide', 'High water', 'i-lucide-waves', 'Waves may break', 'here now', level.waves.during)] : [], ...level.nodes.flatMap((n): Lane[] => {
  if (n.kind === 'earth' && n.during) return [visit(n.id, n.label, 'i-lucide-hard-hat', 'Keep dead', 'at work', n.during)]
  if (n.kind === 'source' && n.out) return [visit(n.id, n.label, n.icon ?? 'i-lucide-utility-pole', 'Cable out', 'out', n.out)]
  if (n.kind === 'renewable') return [{ id: n.id, label: n.label, icon: n.icon, color: 'var(--pw-teal)', bars: [], steps: stepsOf(n.profile) }]
  if (n.kind !== 'load') return []
  if (n.profile) return [{ id: n.id, label: n.label, icon: n.icon, color: colorOf(n.id), bars: [], steps: stepsOf(n.profile) }]
  if (!n.jobs) return []
  const load = state.value.loads[n.id]!
  const line = timerOf(level, n.id)
  const color = colorOf(n.id)
  const bars = n.jobs.map((job, i): Bar => {
    const from = line ? state.value.devices[line.id]!.from! : job.from
    const to = line ? from + job.minutes : job.to
    const share = load.served[i]! / job.minutes
    const here = now.value >= from && now.value < to
    return {
      key: `${i}`, from, to, share,
      text: line ? timeOfDay(from) : `${n.demand} A, ${job.minutes} min`,
      state: share >= 1 ? 'done' : !here ? 'ahead' : load.supplied ? 'running' : 'waiting',
    }
  })
  return [{ id: n.id, label: line ? `${n.label}, ${n.demand} A` : n.label, icon: n.icon, color, bars, hours: line && [n.jobs[0]!.from, n.jobs[0]!.to], timer: line?.id }]
})])

/* Moving the start of a timer, with the pointer or the arrow keys */
const drag = ref<{ line: string, x: number, from: number }>()
const canMove = (lane: Lane) => !!lane.timer && phase.value !== 'over' && (state.value.tick === 0 || lane.bars[0]!.from > now.value)

function move(lane: Lane, minute: number) {
  const { from, to } = lane.bars[0]!
  const lowest = Math.max(lane.hours![0], Math.ceil(now.value / SNAP) * SNAP)
  const start = Math.min(lane.hours![1] - (to - from), Math.max(lowest, Math.round(minute / SNAP) * SNAP))
  if (start !== from) act({ type: 'program', line: lane.timer!, from: start })
}
function onDown(e: PointerEvent, lane: Lane) {
  if (!canMove(lane) || e.button !== 0) return
  const bar = e.currentTarget as HTMLElement
  bar.setPointerCapture(e.pointerId)
  drag.value = { line: lane.timer!, x: e.clientX, from: lane.bars[0]!.from }
  select({ kind: 'line', id: lane.timer! })
}
function onMove(e: PointerEvent, lane: Lane) {
  const d = drag.value
  if (!d || d.line !== lane.timer) return
  move(lane, d.from + (e.clientX - d.x) / props.width * (clockDef.end - clockDef.start))
}
function onKey(e: KeyboardEvent, lane: Lane) {
  const by = { ArrowLeft: -SNAP, ArrowDown: -SNAP, ArrowRight: SNAP, ArrowUp: SNAP }[e.key]
  if (!by || !canMove(lane)) return
  e.preventDefault()
  select({ kind: 'line', id: lane.timer! })
  move(lane, lane.bars[0]!.from + by * (e.shiftKey ? 4 : 1))
}

const spoken = (lane: Lane, b: Bar) => `${lane.label}, ${timeOfDay(b.from)} to ${timeOfDay(b.to)}, ${{ ahead: 'still to come', waiting: 'waiting for power', running: lane.busy ?? 'has power', done: 'done' }[b.state]}`
</script>

<template>
  <div class="plan timeline mb-1 grid">
    <ul class="pr-3" aria-hidden="true">
      <li v-for="l in lanes" :key="l.id" class="flex items-center gap-2 text-xs whitespace-nowrap" :style="{ height: `${LANE}px` }">
        <UIcon :name="l.icon" class="size-3.5 shrink-0" :style="{ color: l.color }" />
        <span class="min-w-0 truncate text-highlighted">{{ l.label }}</span>
      </li>
    </ul>
    <div class="relative min-w-0" :style="{ height: `${LANE * lanes.length}px` }">
      <template v-if="width">
        <div v-for="(l, i) in lanes" :key="l.id" class="plan-lane absolute inset-x-0" :style="{ 'top': `${i * LANE}px`, 'height': `${LANE}px`, '--c': l.color }">
          <svg v-if="l.steps" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <path :d="l.steps.area" class="plan-area" />
            <path :d="l.steps.line" class="plan-step" />
            <text v-for="t in l.steps.labels" :key="t.x" :x="t.x" :y="t.y" class="plan-amps">{{ t.text }}</text>
          </svg>
          <span v-if="l.hours" class="plan-hours absolute inset-y-[3px] rounded-md" :style="{ left: `${at(l.hours[0])}px`, width: `${at(l.hours[1]) - at(l.hours[0])}px` }" aria-hidden="true" />
          <div
            v-for="b in l.bars"
            :key="b.key"
            class="plan-bar absolute inset-y-[3px] flex items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11px] leading-none font-medium whitespace-nowrap tabular-nums"
            :class="{ 'plan-crew': l.crew, 'plan-timer': canMove(l), 'plan-held': drag?.line === l.timer && !!l.timer }"
            :data-state="b.state"
            :style="{ left: `${at(b.from)}px`, width: `${at(b.to) - at(b.from)}px`, paddingInline: at(b.to) - at(b.from) < 56 ? '4px' : undefined }"
            :role="canMove(l) ? 'slider' : 'img'"
            :tabindex="canMove(l) ? 0 : undefined"
            :aria-label="canMove(l) ? `Start of ${l.label}` : spoken(l, b)"
            :aria-valuemin="canMove(l) ? l.hours![0] : undefined"
            :aria-valuemax="canMove(l) ? l.hours![1] - (b.to - b.from) : undefined"
            :aria-valuenow="canMove(l) ? b.from : undefined"
            :aria-valuetext="canMove(l) ? `${timeOfDay(b.from)} to ${timeOfDay(b.to)}` : undefined"
            :title="`${l.label}: ${timeOfDay(b.from)} to ${timeOfDay(b.to)}${l.timer ? `, ${minutesLabel(b.to - b.from)}` : ''}`"
            @pointerdown="onDown($event, l)"
            @pointermove="onMove($event, l)"
            @pointerup="drag = undefined"
            @pointercancel="drag = undefined"
            @keydown="onKey($event, l)"
          >
            <span v-if="!l.crew" class="plan-done absolute inset-y-0 left-0" :style="{ width: `${b.share * 100}%` }" aria-hidden="true" />
            <UIcon v-if="b.state === 'done'" name="i-lucide-check" class="relative size-3 shrink-0" />
            <UIcon v-else-if="b.state === 'waiting'" name="i-lucide-hourglass" class="relative size-3 shrink-0" />
            <span class="relative truncate">{{ b.text }}</span>
            <span v-if="canMove(l)" class="plan-grip relative ml-auto" aria-hidden="true" />
          </div>
        </div>
        <span class="plan-now pointer-events-none absolute inset-y-0" :style="{ left: `${x(timeOf(state)) - 0.75}px` }" aria-hidden="true" />
      </template>
    </div>
  </div>
</template>

<style>
.plan-lane::before {
  content: "";
  position: absolute;
  inset: 3px 0;
  border-radius: 6px;
  background: rgb(255 255 255 / 0.025);
}
.plan-area { fill: color-mix(in srgb, var(--c) 16%, transparent); }
.plan-step { fill: none; stroke: var(--c); stroke-width: 1.5; stroke-linejoin: round; }
.plan-amps { fill: var(--ui-text); font-size: 11px; font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--pw-card); stroke-width: 3px; }

.plan-hours { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--c) 13%, transparent) 0 4px, transparent 4px 8px); }
.plan-bar {
  color: #fff;
  background: color-mix(in srgb, var(--c) 34%, var(--pw-card));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 60%, transparent);
  transition: left 200ms var(--pw-ease), box-shadow 200ms ease, opacity 200ms ease;
}
.plan-done { background: linear-gradient(90deg, color-mix(in srgb, var(--c) 78%, #000), color-mix(in srgb, var(--c) 88%, #000)); }
.plan-bar[data-state="waiting"] { box-shadow: inset 0 0 0 1.5px var(--ui-warning); }
.plan-bar[data-state="done"] { opacity: 0.75; }
.plan-bar.plan-crew {
  color: #fca5a5;
  background: color-mix(in srgb, var(--ui-error) 14%, var(--pw-card));
  border: 1px dashed color-mix(in srgb, var(--ui-error) 65%, transparent);
  box-shadow: none;
}
.plan-timer {
  cursor: grab;
  touch-action: pan-y;
  background: linear-gradient(90deg, color-mix(in srgb, var(--c) 72%, #000), color-mix(in srgb, var(--c) 86%, #000));
}
.plan-timer:hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, #fff 45%, transparent); }
.plan-timer.plan-held { cursor: grabbing; transition: none; }
.plan-timer:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.plan-grip { width: 2px; height: 9px; border-radius: 1px; background: rgb(255 255 255 / 0.85); }
.plan-now { width: 1.5px; border-radius: 1px; background: #fff; }
@media (prefers-reduced-motion: reduce) {
  .plan-bar { transition: none; }
}
</style>
