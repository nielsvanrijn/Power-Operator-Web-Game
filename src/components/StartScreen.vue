<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { clock } from '../composables/clock'
import { clearProgress, progress } from '../composables/progress'
import ElectricSparks from '../effects/electric-sparks/ElectricSparks.vue'
import HoldButton from '../effects/hold-button/HoldButton.vue'
import { LEVELS } from '../levels'
import CableLayer from './CableLayer.vue'

const emit = defineEmits<{ play: [id: string] }>()

const sparks = useTemplateRef<InstanceType<typeof ElectricSparks>>('sparks')

function flip() {
  progress.desk = !progress.desk
  sparks.value?.trigger(undefined, { preset: progress.desk ? 'burst' : 'fizzle', intensity: 1.2 })
}

const next = computed(() => LEVELS.find(l => !progress.levels[l.id]?.lamps)?.id)
const started = computed(() => Object.keys(progress.levels).length > 0)
</script>

<template>
  <div class="mx-auto flex min-h-dvh overflow-clip max-w-270 flex-col justify-center gap-8 px-4 py-8 sm:px-8 sm:py-10">
    <header class="flex items-center justify-between gap-6">
      <div>
        <h1 class="sign text-5xl leading-[0.95] text-highlighted sm:text-7xl">Power Operator</h1>
        <p class="mt-3 max-w-md text-[15px]/6 sm:text-base/7">
          Night desk of a small coastal grid. Read the board, route the power, and keep the lights on when something gives.
        </p>
      </div>
      <ElectricSparks ref="sparks" target="button">
        <button type="button" role="switch" class="desk-switch plate" :class="{ 'desk-on': progress.desk }" :aria-checked="progress.desk" aria-label="Desk power" @click="flip">
          <span class="desk-slot" aria-hidden="true"><span class="desk-lever" /></span>
          <span class="sign mt-2 block text-base leading-none text-highlighted">Desk</span>
          <span class="mt-1 block text-xs text-muted">{{ progress.desk ? 'On' : 'Off' }}</span>
        </button>
      </ElectricSparks>
    </header>

    <main>
      <h2 class="sr-only">Shifts</h2>
      <ul class="grid gap-3.5 md:grid-cols-3">
        <li v-for="l in LEVELS" :key="l.id">
          <button type="button" class="shift panel group flex size-full flex-col overflow-hidden text-left" :class="{ 'shift-lit': progress.desk }" @click="progress.desk = true; emit('play', l.id)">
            <span class="shift-board block w-full p-3 max-md:hidden" aria-hidden="true">
              <svg :viewBox="`0 0 ${l.size.wide[0] * 40} ${l.size.wide[1] * 36}`" class="block h-36 w-full">
                <CableLayer :level="l" layout="wide" :ux="40" :uy="36" :lit="progress.desk" />
                <rect v-for="n in l.nodes" :key="n.id" :x="n.at.wide[0] * 40 - (n.kind === 'load' ? 21 : 13)" :y="n.at.wide[1] * 36 - 13" :width="n.kind === 'load' ? 42 : 26" height="26" :rx="n.kind === 'selector' ? 13 : 5" class="shift-node" />
              </svg>
            </span>
            <span class="flex flex-1 flex-col p-4">
              <span class="flex items-start justify-between gap-3">
                <span class="sign text-2xl leading-none text-highlighted">{{ l.title }}</span>
                <span class="flex gap-1" role="img" :aria-label="`${progress.levels[l.id]?.lamps ?? 0} of 3 lamps`">
                  <span v-for="i in 3" :key="i" class="lamp size-4" :class="{ 'lamp-on': i <= (progress.levels[l.id]?.lamps ?? 0) }" />
                </span>
              </span>
              <span class="mt-2 text-sm/5">{{ l.tagline }}</span>
              <span class="mt-auto flex items-center gap-1.5 pt-4 text-sm font-bold" :class="l.id === next ? 'text-primary' : 'text-highlighted'">
                <UIcon name="i-lucide-play" class="size-4" />{{ progress.levels[l.id]?.lamps ? 'Run again' : 'Start shift' }}
                <span v-if="progress.levels[l.id]?.lamps" class="ml-auto text-[13px] font-normal tabular-nums text-muted">Best {{ clock(progress.levels[l.id]!.time) }}</span>
              </span>
            </span>
          </button>
        </li>
      </ul>
    </main>

    <footer class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <USwitch v-model="progress.relaxed" label="Half speed" description="Gives you twice the time for everything." />
      <HoldButton v-if="started" label="Hold to clear progress" confirmed-label="Progress cleared" confirmed-text="Progress cleared" icon="i-lucide-eraser" size="sm" color="neutral" variant="ghost" @confirm="clearProgress" />
    </footer>
  </div>
</template>

<style>
.desk-switch {
  width: 5.75rem;
  padding: 0.7rem 0.7rem 0.8rem;
  text-align: center;
}

.desk-switch:focus-visible, .shift:focus-visible {
  outline: 3px solid var(--cream);
  outline-offset: 3px;
}

.desk-slot {
  position: relative;
  display: block;
  height: 6rem;
  border-radius: 6px;
  background: var(--well);
  box-shadow: inset 0 3px 9px rgb(0 0 0 / 0.85), 0 1px 0 rgb(255 255 255 / 0.16);
}

.desk-lever {
  position: absolute;
  inset: 6px 8px auto;
  height: 2.4rem;
  border-radius: 5px;
  background: repeating-linear-gradient(rgb(0 0 0 / 0.3) 0 2px, transparent 2px 6px) 50% 50% / 50% 16px no-repeat, linear-gradient(#fffaf0, #e6dcc2 45%, #a89d80);
  box-shadow: 0 5px 8px rgb(0 0 0 / 0.65), inset 0 0 0 1px #fffdf2;
  translate: 0 2.85rem;
  transition: translate 0.18s cubic-bezier(0.5, 0, 0.6, 1.4);
}

.desk-on .desk-lever { translate: 0 0; }
.desk-on .desk-slot { background: linear-gradient(transparent 45%, var(--live)), var(--well); }

.shift { cursor: pointer; }
.shift:hover { box-shadow: inset 0 0 0 1px var(--engraved); }
.shift-board { background: url("../assets/board-tiles.svg") 0 0 / 192px; box-shadow: inset 0 -6px 12px -4px rgb(0 0 0 / 0.5); }
.shift-node { fill: var(--steel); stroke: #a37d42; stroke-width: 2.5; }
.shift-lit .shift-node { stroke: var(--live); }
</style>
