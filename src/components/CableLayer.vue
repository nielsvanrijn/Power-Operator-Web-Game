<script setup lang="ts">
import { computed } from 'vue'
import { pathOf, splitFree, toD } from '../composables/geometry'
import { toneColor } from '../composables/parts'
import { lineRatio } from '../sim/engine'
import { traceFeeds } from '../sim/feed'
import type { LayoutName, LevelDef, SimState } from '../sim/types'

const props = defineProps<{ level: LevelDef, layout: LayoutName, ux: number, uy: number, state?: SimState, lit?: boolean }>()

/** Distance between two pulses on a cable, in px */
const PERIOD = 84

const shapes = computed(() => props.level.lines.map((l) => {
  const { before, after } = splitFree(props.level, l, props.layout, { ux: props.ux, uy: props.uy }, l.deviceAt?.[props.layout])
  return { id: l.id, whole: toD(pathOf(props.level, l, props.layout), props.ux, props.uy), halves: [toD(before, 1, 1), toD(after, 1, 1)] }
}))

const feeds = computed(() => traceFeeds(props.level, props.state).lines)

const cables = computed(() => shapes.value.map((s) => {
  const tones = feeds.value[s.id]!.map(toneColor)
  const line = props.state?.lines[s.id]
  if (!line) return { ...s, tones, hot: [!!props.lit, !!props.lit], ratio: 0, flowing: false, back: false, over: false, burnt: false }
  const ratio = lineRatio(props.level, props.state!, s.id)
  return { ...s, tones, hot: line.hot, ratio, flowing: Math.abs(line.flow) > 0.5, back: line.flow < 0, over: ratio > 1.000001, burnt: line.burnt }
}))
</script>

<template>
  <g v-for="c in cables" :key="c.id" fill="none" stroke-linejoin="round">
    <path :d="c.whole" class="cable-gap" />
    <path :d="c.whole" class="cable" :class="{ 'cable-burnt': c.burnt }" />
    <template v-for="(d, i) in c.halves" :key="i">
      <path v-if="c.hot[i]" :d="d" class="cable-halo" :stroke="c.over ? 'var(--ui-warning)' : c.tones[i]" :stroke-width="4 + Math.min(1.2, c.ratio) * 11" />
      <path v-if="c.hot[i]" :d="d" pathLength="1" class="cable-live" :class="{ 'cable-from-end': c.back || (i === 1 && !c.hot[0]) }" :stroke="c.tones[i]" />
    </template>
    <path v-if="c.over" :d="c.whole" class="cable-over" />
    <!-- Dashes of growing length stack into one soft pulse; more load, faster pulses -->
    <g v-if="c.flowing" class="cable-flow" :class="{ 'cable-back': c.back }" :style="{ '--dur': `${(2.3 - 1.5 * Math.min(1, c.ratio)).toFixed(2)}s` }">
      <path v-for="k in 5" :key="k" :d="c.whole" :stroke="c.over ? 'var(--ui-warning)' : c.tones[0]" :stroke-dasharray="`${k * 5} ${PERIOD - k * 5}`" :style="{ '--k': `${k * 2.5}px` }" />
    </g>
  </g>
</template>

<style>
.cable-gap { stroke: var(--pw-card); stroke-width: 9; }
.cable { stroke: var(--pw-dead); stroke-width: 1.75; }
.cable-halo { stroke-opacity: 0.17; transition: stroke-width 0.3s var(--pw-ease); }
.cable-live {
  stroke-width: 2;
  stroke-dasharray: 1 2;
  transition: stroke-dashoffset 0.5s cubic-bezier(0.65, 0, 0.35, 1);
}
@starting-style {
  .cable-live { stroke-dashoffset: 1; }
  .cable-live.cable-from-end { stroke-dashoffset: -1; }
}
.cable-flow path {
  stroke-width: 3;
  stroke-linecap: round;
  stroke-opacity: 0.32;
  animation: cable-flow var(--dur) linear infinite;
}
.cable-back path { animation-direction: reverse; }
/* Ticks on both sides, so an overload reads without its colour */
.cable-over { stroke: var(--ui-warning); stroke-width: 13; stroke-dasharray: 2 6; }
.cable-burnt { stroke: var(--ui-error); stroke-dasharray: 3 7; }

@keyframes cable-flow {
  from { stroke-dashoffset: var(--k); }
  to { stroke-dashoffset: calc(var(--k) - 84px); }
}
@media (prefers-reduced-motion: reduce) {
  .cable-flow { display: none; }
}
</style>
