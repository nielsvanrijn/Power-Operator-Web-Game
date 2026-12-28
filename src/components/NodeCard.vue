<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { leaves } from '../composables/geometry'
import { nodeSize } from '../composables/parts'
import { timeOfDay } from '../composables/clock'
import { backAt, balanceOf, hzLabel } from '../composables/frequency'
import { loadStatus } from '../composables/plan'
import { useGame } from '../composables/useGame'
import { demandOf, minuteOf } from '../sim/clock'
import { isFrozen } from '../sim/cooling'
import { pumped } from '../sim/engine'
import { COLLAPSE, inBand, NORMAL_HZ } from '../sim/frequency'
import { ARCS_FROM, loadOf, TEST_TIME } from '../sim/joints'
import type { LayoutName, NodeDef } from '../sim/types'

const props = defineProps<{ node: NodeDef, layout: LayoutName, color: string }>()
const { level, state, phase } = useGame()

const CARD_COLORS = { renewable: 'var(--pw-teal)', store: 'var(--pw-lime)', chiller: 'var(--pw-ice)' }

const frozen = computed(() => isFrozen(level, state.value, props.node.id))
const size = computed(() => nodeSize(props.node, props.layout))
const tall = computed(() => props.layout === 'tall')
const source = computed(() => state.value.sources[props.node.id])
const back = computed(() => props.node.kind === 'source' ? backAt(level, state.value, props.node) : undefined)
const balance = computed(() => props.node.kind === 'flywheel' ? balanceOf(level, state.value) : undefined)
const wheel = useTemplateRef<SVGElement>('wheel')
// A tenth of a hertz can't be seen, so the wheel shows it many times over
watch(() => [Math.round(state.value.hz * 10) / 10, phase.value === 'paused'] as const, ([hz, paused]) => {
  for (const spin of wheel.value?.getAnimations() ?? []) spin.playbackRate = paused ? 0 : 1 + (hz - NORMAL_HZ) * 0.35
}, { flush: 'post', immediate: true })
const strained = computed(() => props.node.kind === 'source' && source.value!.output > props.node.capacity * 1.000001)
const load = computed(() => state.value.loads[props.node.id])
const status = computed(() => props.node.kind === 'load' ? loadStatus(level, state.value, props.node) : undefined)
const store = computed(() => state.value.stores[props.node.id])
const feed = computed(() => Math.round(state.value.feeds[props.node.id] ?? 0))
const storeText = computed(() => {
  const n = props.node
  if (n.kind === 'chiller') {
    const { mode, charge } = store.value!
    return `${Math.floor(charge)} l · ${mode === 'rest' ? 'Rest' : feed.value ? `${Math.abs(feed.value)} A` : 'No power'}`
  }
  if (n.kind !== 'store') return ''
  const { mode, charge } = store.value!
  const share = `${Math.round(charge / n.capacity * 100)} %`
  if (mode === 'rest') return `${share} · ${n.fuel ? 'Off' : 'Rest'}`
  return `${share} · ${feed.value ? `${feed.value > 0 ? '+' : '−'}${Math.abs(feed.value)} A` : mode === 'charge' ? 'No flow' : charge ? 'No flow' : 'Empty'}`
})
/** Whether the crew still has to come, is there, or has left; a site without hours is always manned */
const crew = computed(() => {
  if (props.node.kind !== 'earth' || !props.node.during) return 'in'
  const minute = minuteOf(level, state.value)
  return minute < props.node.during[0] ? 'ahead' : minute < props.node.during[1] ? 'in' : 'gone'
})
const box = computed(() => state.value.boxes[props.node.id])

/** A fixed arm on the common cable and one that swings to the chosen cable; the others stay dashed */
const knob = computed(() => {
  const n = props.node
  if (n.kind !== 'selector') return
  const angle = (id: string) => {
    const [x, y] = leaves(level, level.lines.find(l => l.id === id)!, n.id, props.layout)
    return Math.atan2(y, x) * 180 / Math.PI
  }
  const common = angle(n.common)
  // Counted from the common cable, so the arm never swings across it
  const ports = n.ports.map(id => common + (angle(id) - common + 360) % 360)
  const at = state.value.selectors[n.id]!
  const line = level.lines.find(l => l.id === n.common)!
  const live = state.value.lines[n.common]!.hot[line.from === n.id ? 0 : 1]
  return { common, chosen: ports[at]!, ports, live }
})

const joint = computed(() => state.value.joints[props.node.id])
const jointLoad = computed(() => joint.value ? loadOf(level, state.value, props.node.id) : 0)
const jointState = computed(() => {
  const j = joint.value!
  if (j.replaced) return { icon: 'i-lucide-wrench', text: 'New' }
  return j.sound ? { icon: 'i-lucide-circle-check', text: 'Sound' } : { icon: 'i-lucide-circle-dashed', text: 'Untested' }
})

const hosed = computed(() => !!box.value && state.value.hose === props.node.id)

const boxState = computed(() => {
  const b = box.value
  if (!b) return
  if (b.repaired) return { icon: 'i-lucide-wrench', text: 'Repaired' }
  if (!b.inspected) return { icon: 'i-lucide-circle-dashed', text: 'Closed lid' }
  return b.leaking ? { icon: 'i-lucide-droplets', text: `Leak ${Math.round(b.water * 100)} %` } : { icon: 'i-lucide-circle-check', text: 'Sound' }
})
</script>

<template>
  <span v-if="node.kind === 'source'" class="part-card relative flex items-center gap-2 px-2.5 pb-1" :data-tone="source!.tripped ? 'bad' : strained ? 'warn' : undefined" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <UIcon :name="node.icon ?? 'i-lucide-utility-pole'" class="size-4 shrink-0 text-highlighted" />
    <span class="min-w-0 text-left whitespace-nowrap">
      <span class="block text-xs leading-[15px] font-medium text-highlighted">{{ node.label }}</span>
      <span class="block text-[11px] leading-[14px] text-muted tabular-nums">
        <b v-if="source!.tripped" class="font-medium text-error">Tripped</b>
        <span v-else-if="back" class="font-medium text-warning">Back {{ back }}</span>
        <span v-else :class="strained && 'font-medium text-warning'">{{ Math.round(source!.output) }} / {{ node.capacity }} A</span>
      </span>
    </span>
    <span class="track absolute inset-x-2.5 bottom-1 h-[3px]" aria-hidden="true"><span :style="{ width: `${Math.min(1, source!.output / node.capacity) * 100}%` }" /></span>
  </span>

  <span v-else-if="node.kind === 'bus'" class="part-card flex items-center justify-center rounded-full text-xs font-medium text-highlighted" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">{{ node.label }}</span>

  <span v-else-if="node.kind === 'selector'" class="part-card relative block rounded-full" :style="{ width: `${size[0]}px`, height: `${size[1]}px`, color: knob!.live ? color : 'var(--ui-text-highlighted)' }">
    <svg viewBox="0 0 48 48" class="relative z-20 block size-12" fill="none" stroke-linecap="round" aria-hidden="true">
      <path v-for="p in knob!.ports" :key="p" d="M24 24H48" class="knob-rest" :class="{ 'knob-taken': p === knob!.chosen }" :style="{ rotate: `${p}deg` }" />
      <g v-for="part in ['knob-halo', 'knob-line']" :key="part" :class="part">
        <path d="M24 24H48" :style="{ rotate: `${knob!.common}deg` }" />
        <path d="M24 24H48" class="knob-arm" :style="{ rotate: `${knob!.chosen}deg` }" />
      </g>
      <circle cx="24" cy="24" r="4" class="knob-hub" />
    </svg>
    <span class="knob-label absolute z-20 whitespace-nowrap right-[35px] rounded-[5px] px-1.5 text-[11px] leading-[18px] font-medium text-highlighted" :class="tall ? '-bottom-2.5' : '-top-2.5'"><UIcon v-if="frozen" name="i-lucide-snowflake" class="mr-1 inline-block size-3 align-[-2px] text-info" />{{ node.label }}{{ frozen ? ' frozen' : '' }}</span>
  </span>

  <span
    v-else-if="node.kind === 'load'"
    class="part-card relative flex"
    :class="tall ? 'flex-col justify-center gap-0.5 px-2 text-left' : 'items-center gap-2 px-2.5'"
    :data-on="status!.on || undefined"
    :style="{ 'width': `${size[0]}px`, 'height': `${size[1]}px`, '--c': color }"
  >
    <span v-if="tall" class="flex items-center gap-1.5">
      <UIcon :name="node.icon" class="load-icon size-4 shrink-0" />
      <span class="text-[11px] text-muted tabular-nums">{{ Math.round(node.jobs || node.bank ? node.demand : demandOf(level, state, node)) }} A</span>
      <span class="dot ml-auto" :data-on="status!.on || undefined" />
    </span>
    <UIcon v-else :name="node.icon" class="load-icon size-[18px] shrink-0" />
    <span class="min-w-0 text-left whitespace-nowrap" :class="!tall && 'flex-1'">
      <span class="block text-xs leading-4 font-medium text-highlighted">{{ node.label }}</span>
      <span class="flex items-center gap-1 text-[11px] leading-[14px] tabular-nums" :class="status!.tone ? 'font-medium text-warning' : 'text-muted'">
        <UIcon v-if="status!.tone" :name="load!.starting ? 'i-lucide-chevrons-up' : node.jobs ? 'i-lucide-hourglass' : 'i-lucide-battery-warning'" class="size-3 shrink-0" />{{ tall ? status!.short : status!.text }}
      </span>
    </span>
    <span v-if="!tall" class="dot" :data-on="status!.on || undefined" />
  </span>

  <span v-else-if="node.kind === 'box'" class="part-card relative block overflow-hidden px-2.5 pt-2 text-left" :data-tone="box!.inspected && box!.leaking ? 'water' : undefined" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <span v-if="box!.inspected && box!.water > 0.02" class="box-water absolute inset-x-0 bottom-0" :style="{ height: `${box!.water * 100}%` }" aria-hidden="true" />
    <span class="relative flex items-center text-xs leading-4 font-medium whitespace-nowrap text-highlighted" :class="tall ? 'gap-1' : 'gap-1.5'">
      <UIcon name="i-lucide-package" class="size-3.5 shrink-0" />{{ node.label }}
      <UIcon :name="boxState!.icon" class="ml-auto size-3.5 shrink-0" :class="box!.inspected ? 'text-highlighted' : 'text-dimmed'" />
    </span>
    <span class="relative mt-0.5 block text-[11px] leading-[15px] whitespace-nowrap tabular-nums" :class="box!.inspected && box!.leaking ? 'font-medium text-info' : 'text-muted'">{{ boxState!.text }}</span>
    <span class="relative flex items-center gap-1.5 text-[11px] leading-[15px] text-muted">
      <span class="dot" :data-on="box!.live || undefined" />{{ box!.live ? 'Live' : box!.isolated ? 'Isolated' : 'Dead' }}
      <span v-if="hosed" class="ml-auto flex items-center gap-1" :class="pumped(level, state, node.id) ? 'text-info' : 'text-dimmed'"><template v-if="!tall">Hose</template><UIcon name="i-lucide-waves-arrow-down" class="size-3.5 shrink-0" /></span>
    </span>
  </span>

  <span v-else-if="node.kind === 'joint'" class="part-card relative flex items-center gap-2 px-2.5 pb-1 text-left" :class="tall && 'gap-1.5 px-2'" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <svg viewBox="0 0 18 18" class="size-[18px] shrink-0" fill="none" aria-hidden="true" :style="{ color: joint!.live ? color : 'var(--ui-text-dimmed)' }">
      <path d="M1 9h5M12 9h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <rect x="5" y="4" width="8" height="10" rx="2" class="joint-clamp" />
      <path d="M9 6.5v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
    <span class="min-w-0 flex-1 whitespace-nowrap">
      <span class="flex items-center gap-1 text-xs leading-[15px] font-medium text-highlighted">
        {{ node.label }}<span class="ml-auto font-normal text-muted tabular-nums">{{ Math.round(jointLoad) }} A</span>
      </span>
      <span class="flex items-center gap-1 text-[11px] leading-[14px]" :class="joint!.sound ? 'text-success' : 'text-muted'">
        <UIcon :name="jointState.icon" class="size-3 shrink-0" />{{ jointState.text }}
      </span>
    </span>
    <span v-if="!joint!.sound && jointLoad >= ARCS_FROM" class="track absolute inset-x-2.5 bottom-1 h-[2px]" aria-hidden="true"><span :style="{ '--c': 'var(--ui-success)', 'width': `${Math.min(1, joint!.quiet / TEST_TIME) * 100}%` }" /></span>
  </span>

  <span
    v-else-if="node.kind === 'renewable' || node.kind === 'store' || node.kind === 'chiller'"
    class="part-card relative flex items-center gap-2 px-2.5"
    :class="node.kind !== 'renewable' && 'pb-1.5'"
    :data-on="feed > 0 || (node.kind === 'chiller' && feed < 0) || undefined"
    :style="{ 'width': `${size[0]}px`, 'height': `${size[1]}px`, '--c': CARD_COLORS[node.kind] }"
  >
    <UIcon v-if="!tall" :name="node.kind === 'renewable' ? node.icon : node.kind === 'chiller' ? 'i-lucide-thermometer-snowflake' : node.fuel ? 'i-lucide-fuel' : store!.mode === 'charge' ? 'i-lucide-battery-charging' : 'i-lucide-battery-medium'" class="load-icon size-4 shrink-0" />
    <span class="min-w-0 text-left whitespace-nowrap">
      <span class="block text-xs leading-[15px] font-medium text-highlighted">{{ node.label }}</span>
      <span class="block text-[11px] leading-[14px] text-muted tabular-nums">{{ node.kind !== 'renewable' ? storeText : feed ? `Gives ${feed} A` : 'Nothing now' }}</span>
    </span>
    <span v-if="node.kind !== 'renewable'" class="track absolute inset-x-2.5 bottom-1.5 h-[3px]" aria-hidden="true"><span :style="{ '--c': CARD_COLORS[node.kind], 'width': `${store!.charge / node.capacity * 100}%` }" /></span>
  </span>

  <span v-else-if="node.kind === 'flywheel'" class="part-card relative flex items-center gap-2.5 px-2.5 pb-2" :data-tone="inBand(state.hz) ? undefined : 'warn'" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <svg v-if="!tall" ref="wheel" viewBox="0 0 28 28" class="wheel size-7 shrink-0" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="12" stroke="currentColor" stroke-width="2.5" />
      <path d="M14 4v20M5.34 9l17.32 10M5.34 19 22.66 9" stroke="currentColor" stroke-width="1.5" />
      <circle cx="14" cy="14" r="3" fill="currentColor" />
    </svg>
    <span class="min-w-0 text-left whitespace-nowrap tabular-nums">
      <span class="block text-xs leading-[15px] font-medium text-highlighted">{{ node.label }}</span>
      <span class="flex items-center gap-1 text-[13px] leading-[16px] font-medium" :class="inBand(state.hz) ? 'text-highlighted' : 'text-warning'">{{ hzLabel(state.hz) }}<UIcon v-if="balance!.way !== 'level'" :name="balance!.way === 'up' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-3" /></span>
      <span class="block text-[11px] leading-[14px] text-muted">{{ balance!.text }}</span>
    </span>
    <span class="wheel-gauge absolute inset-x-2.5 bottom-1.5" aria-hidden="true"><span :style="{ left: `${(state.hz - NORMAL_HZ + COLLAPSE) / COLLAPSE * 50}%` }" /></span>
  </span>

  <span v-else-if="node.kind === 'earth' && crew !== 'in'" class="part-card flex items-center gap-2 px-2.5" :class="tall && 'gap-1.5 px-2'" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <UIcon name="i-lucide-hard-hat" class="size-4 shrink-0 text-dimmed" />
    <span class="min-w-0 text-left whitespace-nowrap">
      <span class="block text-xs leading-4 font-medium text-highlighted">{{ node.label }}</span>
      <span class="block text-[11px] leading-[14px] text-muted tabular-nums">{{ crew === 'ahead' ? `From ${timeOfDay(node.during![0])}` : 'Gone' }}</span>
    </span>
  </span>

  <span v-else-if="node.kind === 'earth'" class="earth flex items-center gap-2 px-2.5" :class="tall && 'gap-1.5 px-2'" :style="{ width: `${size[0]}px`, height: `${size[1]}px` }">
    <svg viewBox="0 0 14 14" class="size-4 shrink-0" aria-hidden="true"><path d="M7 1v6M1.5 7h11M3.5 10h7M5.5 13h3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none" /></svg>
    <span class="min-w-0 text-left whitespace-nowrap">
      <span class="block text-xs leading-4 font-medium">{{ node.label }}</span>
      <span class="block text-[11px] leading-[14px] opacity-80">{{ tall ? 'Earthed' : 'Earthed, crew' }}</span>
    </span>
  </span>
</template>

<style>
.dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.28);
  transition: background-color 240ms ease, box-shadow 240ms ease;
}
.dot[data-on] { background: var(--ui-success); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-success) 22%, transparent); }

.load-icon { color: var(--ui-text-dimmed); transition: color 240ms ease; }
[data-on] .load-icon { color: var(--c); }
.part-card[data-on] {
  background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--c) 15%, transparent), transparent 70%), var(--pw-box);
  box-shadow: var(--pw-raise);
}

.knob-line, .knob-halo { stroke: currentColor; transition: stroke 240ms ease; }
.knob-line { stroke-width: 2.5; }
.knob-halo { stroke-width: 9; opacity: 0.16; }
.knob-line path, .knob-halo path, .knob-rest { transform-origin: 24px 24px; }
/* Runs past the contact a little and settles, like a heavy blade */
.knob-arm { transition: rotate 420ms cubic-bezier(0.34, 1.45, 0.5, 1); }
.knob-rest { stroke: var(--pw-dead); stroke-width: 1.5; stroke-linecap: butt; stroke-dasharray: 2 4; transition: opacity 200ms ease 160ms; }
.knob-taken { opacity: 0; }
.knob-hub { fill: var(--pw-box); stroke: currentColor; stroke-width: 2; transition: stroke 240ms ease; }
.knob-label { background: #3a3a3e; }

.wheel { color: var(--pw-lime); animation: wheel 1.6s linear infinite; }
@keyframes wheel { to { rotate: 1turn; } }
/* From 48 to 52 Hz, bright where the frequency belongs */
.wheel-gauge { height: 3px; border-radius: 2px; background: linear-gradient(90deg, color-mix(in srgb, var(--ui-warning) 60%, transparent) 24%, transparent 24% 26%, rgb(255 255 255 / 0.3) 26% 74%, transparent 74% 76%, color-mix(in srgb, var(--ui-warning) 60%, transparent) 76%); }
.wheel-gauge span { position: absolute; top: -2px; width: 3px; height: 7px; margin-left: -1.5px; border-radius: 2px; background: #fff; }
@media (prefers-reduced-motion: reduce) {
  .wheel { animation: none; }
}

.joint-clamp { fill: var(--pw-box); stroke: currentColor; stroke-width: 1.5; }

.box-water {
  background: color-mix(in srgb, var(--ui-info) 20%, transparent);
  transition: height 0.2s linear;
}
/* Clear at the edges and faint in between, so it never strikes through the text */
.box-water::before {
  position: absolute;
  inset: 0 0 auto;
  height: 1.5px;
  background: linear-gradient(90deg, var(--ui-info) 7px, color-mix(in srgb, var(--ui-info) 22%, transparent) 7px calc(100% - 7px), var(--ui-info) calc(100% - 7px));
  content: '';
}

.earth {
  border-radius: 12px;
  color: #fca5a5;
  background: color-mix(in srgb, var(--ui-error) 12%, var(--pw-card));
  border: 1px dashed color-mix(in srgb, var(--ui-error) 55%, transparent);
}
</style>
