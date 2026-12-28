<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, useId, useTemplateRef } from 'vue'
import { stamp } from '../composables/clock'
import { watchedLines, type LoadSegment } from '../composables/loadHistory'
import { toneColor } from '../composables/parts'
import { useGame } from '../composables/useGame'
import { limitOf, lineRatio, timeOf } from '../sim/engine'
import { secondsAt } from '../sim/clock'
import { traceFeeds } from '../sim/feed'
import { flywheelOf } from '../sim/frequency'
import DayPlan from './DayPlan.vue'
import FrequencyLane from './FrequencyLane.vue'

const { level, state, loads, trips, outlook } = useGame()

const AXIS = 22
const RADIUS = 4
/** Seconds the axis shows; it doubles once the shift runs past it */
const FIRST_SPAN = 30
const TICKS = level.clock ? [15, 30, 60, 120].map(m => m / level.clock!.rate) : [5, 10, 15, 30, 60, 120, 300]

const uid = useId()
const chart = useTemplateRef<HTMLElement>('chart')
const { width } = useElementSize(chart)

const feeds = traceFeeds(level).lines
const lines = watchedLines(level)
const rowHeight = level.clock && lines.length > 4 ? 23 : level.clock || lines.length > 3 ? 27 : 38
/** Height of the line at 100 % load; an overload rises above it */
const full = rowHeight * 0.62

const now = computed(() => timeOf(state.value))
const span = computed(() => {
  if (level.clock) return secondsAt(level, level.clock.end)
  let s = FIRST_SPAN
  while (s < now.value * 1.05) s *= 2
  return s
})
const x = (t: number) => t / span.value * width.value
const base = (row: number) => (row + 1) * rowHeight - 3
const height = lines.length * rowHeight
const ticks = computed(() => {
  const step = TICKS.find(s => x(s) >= (level.clock ? 52 : 70)) ?? TICKS.at(-1)!
  return Array.from({ length: Math.floor(span.value / step) + 1 }, (_, i) => i * step)
})

const rows = computed(() => lines.map((l, i) => {
  const device = state.value.devices[l.id]!
  const limit = Math.round(limitOf(level, state.value, l.id))
  return {
    id: l.id,
    i,
    label: l.device!.label,
    amps: Math.round(Math.abs(state.value.lines[l.id]!.flow)),
    limit,
    over: lineRatio(level, state.value, l.id) > 1.000001,
    out: device.tripped ? 'Tripped' : device.blown ? 'Blown' : '',
    color: toneColor(feeds[l.id]![0]),
  }
}))

/** Each stretch turns from the level of the one it follows, or from the baseline */
const drawn = computed(() => rows.value.flatMap((r) => {
  const b = base(r.i)
  const list = loads.value.filter(s => s.line === r.id)
  const topOf = (s: LoadSegment) => b - Math.min(1.3, s.ratio) * full
  return list.map((s, i) => {
    const end = s.end ?? now.value
    const [x0, x1, top] = [x(s.start), x(end), topOf(s)]
    const prev = list[i - 1]?.end === s.start ? topOf(list[i - 1]!) : b
    const joins = s.end !== undefined && list[i + 1]?.start === s.end
    const r1 = Math.min(RADIUS, Math.abs(prev - top) / 2, (x1 - x0) / 2)
    const dir = Math.sign(top - prev)
    const tail = s.end === undefined || joins ? '' : `V${b}`
    return {
      key: `${s.line}@${s.start}`,
      line: `M${x0} ${prev}V${top - dir * r1}Q${x0} ${top} ${x0 + r1} ${top}H${x1}${tail}`,
      area: `M${x0} ${b}V${top}H${x1}V${b}Z`,
      x0, x1, top,
      amps: s.amps,
      over: s.ratio > 1.000001,
      running: s.end === undefined,
      row: r.i,
      color: s.ratio > 1.000001 ? 'var(--ui-warning)' : r.color,
    }
  })
}))
/** What is still to come, from now on */
const ahead = computed(() => outlook.value.flatMap((s) => {
  const row = lines.findIndex(l => l.id === s.line)
  const [x0, x1] = [x(Math.max(s.start, now.value)), x(s.end!)]
  const top = base(row) - Math.min(1.3, s.ratio) * full
  return x1 > x0 && s.start > -1 ? [{ key: `${s.line}@${s.start}`, x0, x1, top, bottom: base(row), over: s.ratio > 1.000001, color: rows.value[row]!.color }] : []
}))
const marks = computed(() => trips.value.map(t => ({ ...t, row: lines.findIndex(l => l.id === t.line) })).filter(t => t.row >= 0))
</script>

<template>
  <section class="panel px-4 pt-3 pb-2" :aria-labelledby="`${uid}-t`">
    <header class="mb-1.5 flex items-center gap-3">
      <h2 :id="`${uid}-t`" class="panel-title shrink-0">{{ level.clock ? 'Day plan' : 'Load' }}</h2>
      <span class="text-xs text-muted">{{ level.clock ? `and what each breaker${level.fuseStock ? ' and fuse' : ''} will carry if the board stays as it is` : 'against the limit of each cable and its protection' }}</span>
    </header>
    <DayPlan v-if="level.clock" :width="width" :x="x" />
    <FrequencyLane v-if="flywheelOf(level)" :width="width" :x="x" />
    <div class="timeline grid">
      <ul class="pr-3">
        <li v-for="r in rows" :key="r.id" class="flex items-center gap-2 text-xs whitespace-nowrap tabular-nums" :style="{ height: `${rowHeight}px` }">
          <span class="size-2 shrink-0 rounded-[2.5px]" :style="{ background: r.color }" aria-hidden="true" />
          <span class="font-medium text-highlighted">{{ r.label }}</span>
          <span class="ml-auto" :class="r.out ? 'font-medium text-error' : r.over ? 'font-medium text-warning' : 'text-muted'">{{ r.out || `${r.amps} / ${r.limit} A` }}</span>
        </li>
      </ul>
      <div ref="chart" class="relative min-w-0" :style="{ height: `${height + AXIS}px` }" aria-hidden="true">
        <svg v-if="width" :width="width" :height="height + 4" class="absolute top-0 left-0 block overflow-visible">
          <defs>
            <linearGradient v-for="r in rows" :id="`${uid}-g${r.i}`" :key="r.id" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" :style="{ stopColor: r.color, stopOpacity: 0.28 }" />
              <stop offset="1" :style="{ stopColor: r.color, stopOpacity: 0.03 }" />
            </linearGradient>
            <pattern :id="`${uid}-over`" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <path d="M0 0V5" stroke="var(--ui-warning)" stroke-opacity="0.55" stroke-width="2.5" />
            </pattern>
          </defs>
          <path v-for="t in ticks" :key="`v${t}`" :d="`M${x(t)} 0V${height + 3}`" class="timeline-tick" />
          <g v-for="r in rows" :key="r.id">
            <path :d="`M0 ${base(r.i)}H${width}`" class="timeline-base" />
            <path :d="`M0 ${base(r.i) - full}H${width}`" class="timeline-limit" />
          </g>
          <g v-for="a in ahead" :key="a.key" class="timeline-ahead" :data-over="a.over || undefined">
            <rect :x="a.x0" :y="a.top" :width="a.x1 - a.x0" :height="a.bottom - a.top" :fill="a.over ? `url(#${uid}-over)` : a.color" />
            <path :d="`M${a.x0} ${a.top}H${a.x1}`" :style="{ stroke: a.over ? 'var(--ui-warning)' : a.color }" />
          </g>
          <g v-for="d in drawn" :key="d.key">
            <path :d="d.area" :fill="d.over ? `url(#${uid}-over)` : `url(#${uid}-g${d.row})`" />
            <path :d="d.line" fill="none" stroke-width="1.5" stroke-linecap="round" :style="{ stroke: d.color }" />
            <template v-if="d.running">
              <circle :cx="d.x1" :cy="d.top" r="3" class="timeline-pulse" :style="{ fill: d.color }" />
              <circle :cx="d.x1" :cy="d.top" r="3" stroke-width="1.5" stroke="var(--pw-card)" :style="{ fill: d.color }" />
            </template>
          </g>
          <path v-for="m in marks" :key="`${m.line}${m.at}`" :d="`M${x(m.at) - 3} ${base(m.row) - 9}l6 6m0-6l-6 6`" class="timeline-mark" />
          <path :d="`M${x(now)} 0V${height + 3}`" class="timeline-now" />
        </svg>
        <span
          v-for="t in ticks"
          :key="t"
          class="absolute text-[11px] leading-4 text-dimmed tabular-nums"
          :class="t > 0 && '-translate-x-1/2'"
          :style="{ left: `${x(t)}px`, top: `${height + 5}px`, opacity: Math.abs(x(t) - x(now)) > (t ? 36 : 46) && x(t) < width - 8 ? 1 : 0 }"
        >{{ stamp(level, t) }}</span>
        <span class="timeline-pill absolute rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium tabular-nums" :style="{ left: `${Math.max(0, x(now) - 17)}px`, top: `${height + 4}px` }">{{ stamp(level, now) }}</span>
      </div>
    </div>
  </section>
</template>

<style>
.timeline { grid-template-columns: 132px minmax(0, 1fr); }
.timeline-tick { stroke: rgb(255 255 255 / 0.05); }
.timeline-base { stroke: rgb(255 255 255 / 0.13); }
.timeline-limit { stroke: rgb(255 255 255 / 0.28); stroke-dasharray: 2 4; }
.timeline-ahead rect { opacity: 0.12; }
.timeline-ahead[data-over] rect { opacity: 0.6; }
.timeline-ahead path { fill: none; stroke-width: 1.5; stroke-dasharray: 3 3; stroke-opacity: 0.75; }
.timeline-mark { stroke: var(--ui-error); stroke-width: 1.75; stroke-linecap: round; fill: none; }
.timeline-now { stroke: color-mix(in srgb, var(--ui-primary) 55%, transparent); }
.timeline-pill { color: #8fb8ff; background: color-mix(in srgb, var(--ui-primary) 16%, var(--pw-card)); }
.timeline-pulse { transform-box: fill-box; transform-origin: center; animation: timeline-pulse 1.8s var(--pw-ease) infinite; }
@keyframes timeline-pulse { from { transform: scale(1); opacity: 0.45; } to { transform: scale(3); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .timeline-pulse { display: none; }
}
</style>
