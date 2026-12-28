<script setup lang="ts">
import { useElementSize, usePreferredReducedMotion, useTransition } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { toneColor } from '../composables/parts'
import { timeOfDay } from '../composables/clock'
import { backAt } from '../composables/frequency'
import { loadStatus } from '../composables/plan'
import { useGame } from '../composables/useGame'
import { demandOf, minuteOf } from '../sim/clock'
import { inOrder, lineRatio, objectiveMet } from '../sim/engine'
import { traceFeeds } from '../sim/feed'
import { spreadOf } from '../sim/spread'
import type { NodeDef } from '../sim/types'

const { level, state, phase } = useGame()

const TOP = 13
const NAMES = 158
/** Length of a pulse in px */
const TAIL = 36

const feeds = computed(() => traceFeeds(level, state.value).nodes)
const isCustomer = (n: NodeDef) => n.kind === 'load' || (n.kind === 'store' && !n.fuel) || n.kind === 'chiller' || n.kind === 'flywheel'
const customers = level.nodes.filter(isCustomer)
const origins = level.nodes.filter(n => n.kind === 'source' || n.kind === 'renewable' || n.kind === 'store' || n.kind === 'flywheel')
const mixed = origins.length > 1
/** Wide enough apart to leave room for the names of the origins on the other side */
const LANE = Math.max(27, mixed ? (origins.length * 36 - TOP * 2) / Math.max(1, customers.length - 1) : 0)
const items = computed(() => customers.flatMap((n) => {
  const color = toneColor(feeds.value.get(n.id))
  if (n.kind === 'store' || n.kind === 'chiller' || n.kind === 'flywheel') {
    const amps = Math.max(0, -state.value.feeds[n.id]!)
    return [{ id: n.id, label: n.label, icon: { store: 'i-lucide-battery-charging', chiller: 'i-lucide-thermometer-snowflake', flywheel: 'i-lucide-loader-pinwheel' }[n.kind], demand: amps, on: amps > 0, wanted: false, met: false, color }]
  }
  if (n.kind !== 'load') return []
  const goal = level.objectives.find(o => (o.kind === 'supply' || o.kind === 'jobs') && o.load === n.id)
  const demand = Math.round(n.jobs ? n.demand : demandOf(level, state.value, n))
  return [{ id: n.id, label: n.label, icon: n.icon, demand, on: loadStatus(level, state.value, n).on, wanted: !!goal, met: !!goal && objectiveMet(level, state.value, goal), color }]
}))
const tasks = computed(() => level.objectives.filter(o => o.kind === 'repair' || o.kind === 'in-service').map(o => ({
  text: o.kind === 'repair'
    ? level.loose ? `Replace the loose ${level.loose.orders[0]!.length > 1 ? 'clamps' : 'clamp'}` : level.waves ? 'Repair every leaking box' : 'Repair the leaking box'
    : level.loose ? 'All joints in service' : 'All boxes back in service',
  met: objectiveMet(level, state.value, o),
})))

const output = computed(() => Math.round([...Object.values(state.value.sources).map(s => s.output), ...Object.values(state.value.feeds)].reduce((n, amps) => n + Math.max(0, amps), 0)))
const capacity = computed(() => level.nodes.reduce((n, s) => n + (s.kind === 'source' ? (backAt(level, state.value, s) ? 0 : s.capacity) : Math.max(0, state.value.feeds[s.id] ?? 0)), 0))
const met = computed(() => level.objectives.filter(o => objectiveMet(level, state.value, o)).length)
const steady = computed(() => inOrder(level, state.value))
// The load is fine again, but a hot cable still holds up the sign-off
const cooling = computed(() => met.value === level.objectives.length && !steady.value
  && level.lines.every(l => lineRatio(level, state.value, l.id) <= 1.000001) && level.lines.some(l => state.value.lines[l.id]!.heat > 1))
const dayLeft = computed(() => level.clock ? level.clock.end - minuteOf(level, state.value) : 0)
const held = computed(() => dayLeft.value > 0
  ? 1 - dayLeft.value / (level.clock!.end - level.clock!.start)
  : Math.min(1, state.value.stable / level.hold))
const closing = computed(() => {
  if (dayLeft.value > 0) return `Shift ends at ${timeOfDay(level.clock!.end)}`
  if (steady.value) return 'Stable, keep it there'
  return cooling.value ? 'Wait for the hot cable to cool down' : `Then hold it stable for ${level.hold} s`
})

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

/* With more than one origin, bands show whose power goes where; a band is as wide as its current */
const ORIGIN = 58
const PER_AMP = 0.32
const originColor = (n: NodeDef) => n.kind === 'renewable'
  ? 'var(--pw-teal)'
  : n.kind === 'store' ? 'var(--pw-lime)' : toneColor(origins.filter(o => o.kind === 'source').length > 1 ? level.lines.find(l => l.from === n.id)?.tone : undefined)
/* Keeps the same array while nothing changes: a new one every step would restart the transition */
const shares = computed<number[]>((old) => {
  const list = mixed ? spreadOf(level, state.value) : []
  const next = origins.flatMap(o => customers.map(c => list.find(s => s.from === o.id && s.to === c.id)?.amps ?? 0))
  return old && next.every((n, i) => Math.abs(n - old[i]!) < 0.05) ? old : next
})
const motion = usePreferredReducedMotion()
const shown = useTransition(shares, { duration: 380, disabled: computed(() => motion.value === 'reduce') })
const spread = computed(() => {
  const amps = (o: number, c: number) => Math.max(0, shown.value[o * customers.length + c] ?? 0)
  const heights = origins.map((_, o) => Math.max(30, customers.reduce((n, _, c) => n + amps(o, c) * PER_AMP, 0)))
  const free = Math.max(4, (height.value - heights.reduce((a, b) => a + b, 0)) / origins.length)
  const filled = customers.map(() => 0)
  let y = free / 2
  const bands: { key: string, d: string, color: string }[] = []
  const heads = origins.map((n, o) => {
    const total = customers.reduce((sum, _, c) => sum + amps(o, c), 0)
    const mid = y + heights[o]! / 2
    let from = mid - total * PER_AMP / 2
    customers.forEach((c, i) => {
      const w = amps(o, i) * PER_AMP
      if (w < 0.05) return
      const whole = origins.reduce((sum, _, k) => sum + amps(k, i) * PER_AMP, 0)
      const to = TOP + i * LANE - whole / 2 + filled[i]!
      filled[i]! += w
      const [x0, x1] = [ORIGIN, end.value]
      const m = (x0 + x1) / 2
      bands.push({ key: `${n.id}>${c.id}`, color: originColor(n), d: `M${x0} ${from}C${m} ${from} ${m} ${to} ${x1} ${to}V${to + w}C${m} ${to + w} ${m} ${from + w} ${x0} ${from + w}Z` })
      from += w
    })
    y += heights[o]! + free
    const icon = n.kind === 'flywheel' ? 'i-lucide-loader-pinwheel' : n.kind === 'store' ? n.fuel ? 'i-lucide-fuel' : 'i-lucide-battery-medium' : n.kind === 'renewable' ? n.icon : (n.kind === 'source' && n.icon) || 'i-lucide-utility-pole'
    return { id: n.id, label: n.label, icon, y: mid, amps: Math.round(total), color: originColor(n) }
  })
  return { heads, bands }
})

/* Pulses of light, more often on lanes that carry more */
interface Streak { id: number, lane: number, dur: number }
const streaks = ref<Streak[]>([])
let nextId = 0
let timer: ReturnType<typeof setTimeout> | undefined
function spawn() {
  timer = setTimeout(spawn, 260 + Math.random() * 380)
  const on = items.value.flatMap((it, i) => it.on ? [{ i, demand: it.demand }] : [])
  if (mixed || phase.value !== 'running' || !on.length || streaks.value.length > 9) return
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
        <template v-if="mixed">
          <path v-for="b in spread.bands" :key="b.key" :d="b.d" class="band" :style="{ fill: b.color }" />
          <circle v-for="l in lanes" :key="l.id" :cx="end + 4" :cy="l.y" r="2.5" :fill="l.on ? l.color : 'var(--pw-dead)'" />
        </template>
        <g v-for="l in mixed ? [] : lanes" :key="l.id" fill="none" stroke-linecap="round">
          <path v-if="l.on" :d="l.d" :stroke="l.color" stroke-opacity="0.16" :stroke-width="2 + l.demand * 0.2" />
          <path :d="l.d" :stroke="l.on ? l.color : 'var(--pw-dead)'" stroke-width="1.5" :stroke-dasharray="l.on ? undefined : '2 5'" :stroke-opacity="l.on ? 0.75 : 0.8" />
          <circle :cx="end" :cy="l.y" r="3.5" stroke-width="1.5" :fill="l.on ? l.color : 'var(--pw-card)'" :stroke="l.on ? l.color : 'rgb(255 255 255 / 0.45)'" />
        </g>
        <g v-for="s in streaks" :key="s.id" class="streak" :stroke="lanes[s.lane]!.color" :style="{ '--to': `${TAIL / 2 - lanes[s.lane]!.len}px`, 'animationDuration': `${s.dur}s` }">
          <path v-for="k in 8" :key="k" :d="lanes[s.lane]!.d" :stroke-dasharray="`${k * 4.5} 999`" :style="{ '--k': `${(k - 1) * 2.25}px` }" @animationend="k === 8 && drop(s.id)" />
        </g>
        <circle v-if="!mixed" cx="4" :cy="height / 2" r="3.5" fill="var(--pw-card)" stroke="#fff" stroke-width="1.5" />
      </svg>
      <ul v-if="mixed" class="absolute inset-y-0 left-0" :style="{ width: `${ORIGIN - 6}px` }" aria-label="Sources">
        <li v-for="h in spread.heads" :key="h.id" class="absolute left-0 -translate-y-1/2 text-xs leading-4 tabular-nums" :style="{ top: `${h.y}px` }" :title="h.label">
          <UIcon :name="h.icon" class="block size-3.5" :style="{ color: h.amps ? h.color : 'var(--ui-text-dimmed)' }" />
          <span class="sr-only">{{ h.label }} </span><span :class="h.amps ? 'text-highlighted' : 'text-dimmed'">{{ h.amps }} A</span>
        </li>
      </ul>
      <ul class="absolute inset-y-0 right-0" :style="{ width: `${NAMES}px` }">
        <li v-for="l in lanes" :key="l.id" class="absolute inset-x-0 flex h-[22px] items-center gap-2 text-xs" :style="{ top: `${l.y - 11}px` }">
          <UIcon :name="l.icon" class="size-3.5 shrink-0" :style="{ color: l.on ? l.color : 'var(--ui-text-dimmed)' }" />
          <span class="min-w-0 truncate" :class="l.on ? 'text-highlighted' : 'text-muted'">{{ l.label }}</span>
          <span class="ml-auto text-muted tabular-nums">{{ l.demand }} A</span>
          <UIcon v-if="l.wanted" :name="l.met ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'" class="size-3.5 shrink-0" :class="l.met ? 'text-success' : 'text-dimmed'" />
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
        <span>{{ closing }}</span>
        <span v-if="steady && dayLeft <= 0">{{ Math.max(0, level.hold - state.stable).toFixed(1) }} s</span>
      </p>
      <span class="track mt-1.5 block h-1" aria-hidden="true"><span :style="{ '--c': dayLeft > 0 ? 'var(--pw-ink)' : 'var(--ui-success)', 'width': `${held * 100}%` }" /></span>
    </div>
  </section>
</template>

<style>
.band { opacity: 0.55; }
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
