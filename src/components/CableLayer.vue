<script setup lang="ts">
import { computed } from 'vue'
import { pathOf, splitPath, toD } from '../composables/geometry'
import type { LayoutName, LevelDef, SimState } from '../sim/types'

const props = defineProps<{ level: LevelDef, layout: LayoutName, ux: number, uy: number, state?: SimState, lit?: boolean }>()

const shapes = computed(() => props.level.lines.map((l) => {
  const path = pathOf(props.level, l, props.layout)
  const { before, after } = splitPath(path, l.deviceAt?.[props.layout] ?? 0.5)
  return { id: l.id, capacity: l.capacity, whole: toD(path, props.ux, props.uy), halves: [toD(before, props.ux, props.uy), toD(after, props.ux, props.uy)] }
}))

function flowClass(flow: number, capacity: number) {
  if (Math.abs(flow) < 0.5) return ''
  const ratio = Math.abs(flow) / capacity
  return `cable-flow ${flow < 0 ? 'cable-back' : ''} ${ratio > 0.7 ? 'cable-fast' : ratio < 0.3 ? 'cable-slow' : ''}`
}
</script>

<template>
  <g v-for="s in shapes" :key="s.id" fill="none" stroke-linejoin="round">
    <path :d="s.whole" class="cable-halo" />
    <path :d="s.whole" class="cable-groove" />
    <path :d="s.whole" class="cable-core" :class="{ 'cable-live': lit }" />
    <path v-if="!state" :d="s.whole" class="cable-shine" />
    <template v-if="state">
      <path v-if="Math.abs(state.lines[s.id]!.flow) > s.capacity * 1.000001" :d="s.whole" class="cable-over" />
      <template v-for="(d, i) in s.halves" :key="i">
        <path v-if="state.lines[s.id]!.hot[i]" :d="d" class="cable-core cable-live" />
      </template>
      <path :d="s.whole" class="cable-shine" />
      <path v-if="flowClass(state.lines[s.id]!.flow, s.capacity)" :d="s.whole" :class="flowClass(state.lines[s.id]!.flow, s.capacity)" />
      <path v-if="state.lines[s.id]!.burnt" :d="s.whole" class="cable-burnt" />
    </template>
  </g>
</template>

<style>
.cable-halo { stroke: #40584f; stroke-width: 15; }
.cable-groove { stroke: #0b1210; stroke-width: 12; }
.cable-core { stroke: var(--cable); stroke-width: 6.5; }
.cable-shine { stroke: rgb(255 255 255 / 0.35); stroke-width: 1.4; translate: -1.2px -1.2px; }
.cable-live { stroke: var(--live); }
.cable-flow {
  stroke: #6b4a08;
  stroke-width: 2.8;
  stroke-dasharray: 5 13;
  stroke-linecap: round;
  animation: cable-flow 0.9s linear infinite;
}
.cable-back { animation-direction: reverse; }
.cable-slow { animation-duration: 1.5s; }
.cable-fast { animation-duration: 0.55s; }
/* Notches on both sides, so an overload reads without its colour */
.cable-over { stroke: var(--alarm); stroke-width: 15; stroke-dasharray: 4 5; }
.cable-burnt { stroke: #0b0f0e; stroke-width: 6; stroke-dasharray: 9 7; }

@keyframes cable-flow {
  to { stroke-dashoffset: -18; }
}
</style>
