<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { toneColor } from '../composables/parts'
import { useGame } from '../composables/useGame'
import { inOrder, lineRatio, objectiveMet } from '../sim/engine'
import { traceFeeds } from '../sim/feed'
import type { LoadDef } from '../sim/types'

const { level, state, phase } = useGame()

const LANE = 27
const TOP = 13
const NAMES = 158
/** Length of a pulse in px */
const TAIL = 36

const feeds = computed(() => traceFeeds(level, state.value).nodes)
const items = computed(() => level.nodes.filter((n): n is LoadDef => n.kind === 'load').map(n => ({
  id: n.id,
  label: n.label,
  icon: n.icon,
  demand: n.demand,
  on: state.value.loads[n.id]!.supplied,
  wanted: level.objectives.some(o => o.kind === 'supply' && o.load === n.id),
  color: toneColor(feeds.value.get(n.id)),
})))
const tasks = computed(() => level.objectives.filter(o => o.kind !== 'supply').map(o => ({
  text: o.kind === 'repair' ? 'Repair the leaking box' : 'All boxes back in service',
  met: objectiveMet(state.value, o),
})))

const output = computed(() => Math.round(Object.values(state.value.sources).reduce((n, s) => n + s.output, 0)))
const capacity = level.nodes.reduce((n, s) => n + (s.kind === 'source' ? s.capacity : 0), 0)
const met = computed(() => level.objectives.filter(o => objectiveMet(state.value, o)).length)
const steady = computed(() => inOrder(level, state.value))
// The load is fine again, but a hot cable still holds up the sign-off
const cooling = computed(() => met.value === level.objectives.length && !steady.value
  && level.lines.every(l => lineRatio(level, state.value, l.id) <= 1.000001) && level.lines.some(l => state.value.lines[l.id]!.heat > 1))
const held = computed(() => Math.min(1, state.value.stable / level.hold))

/* One lane per load, fanning out from the intake */
const flow = useTemplateRef<HTMLElement>('flow')
const { width } = useElementSize(flow)
const height = computed(() => TOP * 2 + (items.value.length - 1) * LANE)
const end = computed(() => Math.max(60, width.value - NAMES - 10))
const lanes = computed(() => {
  const mid = height.value / 2
  const x1 = 4 + (end.value - 4) * 0.2
  const x2 = 4 + (end.value - 4) * 0.72
  const bend = (x2 - x1) * 0.55
  return items.value.map((it, i) => {
    const y = TOP + i * LANE
    return { ...it, y, len: end.value + Math.abs(y - mid) * 0.45, d: `M4 ${mid}H${x1}C${x1 + bend} ${mid} ${x2 - bend} ${y} ${x2} ${y}H${end.value}` }
  })
})

/* Pulses of light, more often on lanes that carry more */
interface Streak { id: number, lane: number, dur: number }
const streaks = ref<Streak[]>([])
let nextId = 0
let timer: ReturnType<typeof setTimeout> | undefined
function spawn() {
  timer = setTimeout(spawn, 260 + Math.random() * 380)
  const on = items.value.flatMap((it, i) => it.on ? [{ i, demand: it.demand }] : [])
  if (phase.value !== 'running' || !on.length || streaks.value.length > 9) return
  let r = Math.random() * on.reduce((n, o) => n + o.demand, 0)
  const lane = (on.find(o => (r -= o.demand) <= 0) ?? on[0]!).i
  streaks.value.push({ id: nextId++, lane, dur: lanes.value[lane]!.len / 110 })
}
const drop = (id: number) => (streaks.value = streaks.value.filter(s => s.id !== id))
onMounted(() => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) spawn()
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <section class="panel px-4 pt-3 pb-3.5" aria-labelledby="order-title">
    <header class="flex items-center justify-between gap-3">
      <h2 id="order-title" class="panel-title">Work order</h2>
      <span class="pill tabular-nums" :data-tone="met === level.objectives.length ? 'good' : undefined">{{ met }} of {{ level.objectives.length }} done</span>
    </header>
    <p class="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
      <b class="text-[22px] leading-[30px] font-medium tracking-[-0.02em] text-highlighted">{{ output }} A</b>
      <span class="text-xs text-muted">of {{ capacity }} A available</span>
    </p>

    <div ref="flow" class="relative mt-2" :style="{ height: `${height}px` }">
      <svg v-if="width" :width="width" :height="height" class="block overflow-visible" aria-hidden="true">
        <g v-for="l in lanes" :key="l.id" fill="none" stroke-linecap="round">
          <path v-if="l.on" :d="l.d" :stroke="l.color" stroke-opacity="0.16" :stroke-width="2 + l.demand * 0.2" />
          <path :d="l.d" :stroke="l.on ? l.color : 'var(--pw-dead)'" stroke-width="1.5" :stroke-dasharray="l.on ? undefined : '2 5'" :stroke-opacity="l.on ? 0.75 : 0.8" />
          <circle :cx="end" :cy="l.y" r="3.5" stroke-width="1.5" :fill="l.on ? l.color : 'var(--pw-card)'" :stroke="l.on ? l.color : 'rgb(255 255 255 / 0.45)'" />
        </g>
        <g v-for="s in streaks" :key="s.id" class="streak" :stroke="lanes[s.lane]!.color" :style="{ '--to': `${TAIL / 2 - lanes[s.lane]!.len}px`, 'animationDuration': `${s.dur}s` }">
          <path v-for="k in 8" :key="k" :d="lanes[s.lane]!.d" :stroke-dasharray="`${k * 4.5} 999`" :style="{ '--k': `${(k - 1) * 2.25}px` }" @animationend="k === 8 && drop(s.id)" />
        </g>
        <circle cx="4" :cy="height / 2" r="3.5" fill="var(--pw-card)" stroke="#fff" stroke-width="1.5" />
      </svg>
      <ul class="absolute inset-y-0 right-0" :style="{ width: `${NAMES}px` }">
        <li v-for="l in lanes" :key="l.id" class="absolute inset-x-0 flex h-[22px] items-center gap-2 text-xs" :style="{ top: `${l.y - 11}px` }">
          <UIcon :name="l.icon" class="size-3.5 shrink-0" :style="{ color: l.on ? l.color : 'var(--ui-text-dimmed)' }" />
          <span class="min-w-0 truncate" :class="l.on ? 'text-highlighted' : 'text-muted'">{{ l.label }}</span>
          <span class="ml-auto text-muted tabular-nums">{{ l.demand }} A</span>
          <UIcon v-if="l.wanted" :name="l.on ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'" class="size-3.5 shrink-0" :class="l.on ? 'text-success' : 'text-dimmed'" />
          <span v-else class="size-3.5 shrink-0" />
          <span class="sr-only">{{ l.on ? 'has power' : 'no power' }}{{ l.wanted ? '' : ', not in the order' }}</span>
        </li>
      </ul>
    </div>

    <ul v-if="tasks.length" class="mt-2 space-y-1">
      <li v-for="t in tasks" :key="t.text" class="flex items-center gap-2 text-xs" :class="t.met ? 'text-highlighted' : 'text-muted'">
        <UIcon :name="t.met ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'" class="size-3.5 shrink-0" :class="t.met ? 'text-success' : 'text-dimmed'" />
        {{ t.text }}<span class="sr-only">{{ t.met ? ', done' : ', open' }}</span>
      </li>
    </ul>

    <div class="mt-3">
      <p class="flex justify-between text-xs tabular-nums" :class="steady ? 'text-highlighted' : 'text-muted'">
        <span>{{ steady ? 'Stable, keep it there' : cooling ? 'Wait for the hot cable to cool down' : `Then hold it stable for ${level.hold} s` }}</span>
        <span v-if="steady">{{ Math.max(0, level.hold - state.stable).toFixed(1) }} s</span>
      </p>
      <span class="track mt-1.5 block h-1" aria-hidden="true"><span :style="{ '--c': 'var(--ui-success)', 'width': `${held * 100}%` }" /></span>
    </div>
  </section>
</template>

<style>
.streak path {
  fill: none;
  stroke-width: 2.75;
  stroke-linecap: round;
  stroke-opacity: 0.2;
  animation: streak linear both;
  animation-duration: inherit;
}
@keyframes streak {
  from { stroke-dashoffset: calc(24px + var(--k)); }
  to { stroke-dashoffset: calc(var(--to) + var(--k)); }
}
</style>
