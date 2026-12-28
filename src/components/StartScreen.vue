<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { play } from '../audio/player'
import { clock, points } from '../composables/clock'
import { clearProgress, progress } from '../composables/progress'
import ElectricSparks from '../effects/electric-sparks/ElectricSparks.vue'
import HoldButton from '../effects/hold-button/HoldButton.vue'
import { LEVELS, SHIFTS, TRAINING } from '../levels'
import { NIGHT_ID } from '../levels/night-shift'
import CableLayer from './CableLayer.vue'

const emit = defineEmits<{ play: [id: string] }>()

const sparks = useTemplateRef<InstanceType<typeof ElectricSparks>>('sparks')
const shifts = useTemplateRef<InstanceType<typeof ElectricSparks>[]>('shifts')

function flip() {
  progress.desk = !progress.desk
  play(progress.desk ? 'breaker-on' : 'breaker-off')
  play(progress.desk ? 'surge' : 'arc', { delay: 0.04, force: 0.8 })
  sparks.value?.trigger(undefined, { preset: progress.desk ? 'burst' : 'fizzle', intensity: 1.2 })
  // The power reaches the boards one after another
  if (progress.desk) shifts.value?.forEach((s, i) => setTimeout(() => s.trigger(undefined, { preset: 'trace', intensity: 0.8 }), 180 + i * 160))
}

const next = computed(() => LEVELS.find(l => !progress.levels[l.id]?.lamps)?.id)
const topScore = computed(() => Math.max(0, ...Object.values(progress.nights.scores)))
const done = (id: string) => !!progress.levels[id]?.lamps
const started = computed(() => Object.keys(progress.levels).length > 0)
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-260 flex-col justify-center gap-7 overflow-clip px-4 py-8 sm:px-8 sm:py-10">
    <header class="flex items-end justify-between gap-6">
      <div>
        <h1 class="text-2xl leading-8 font-medium tracking-[-0.03em] text-highlighted sm:text-4xl sm:leading-12">Power Operator</h1>
        <p class="mt-1.5 max-w-md text-sm/6 text-muted">
          Night desk of a small coastal grid. Read the board, route the power, and keep the lights on when something gives.
        </p>
      </div>
      <ElectricSparks ref="sparks" target="button">
        <button type="button" role="switch" class="desk panel" :aria-checked="progress.desk" aria-label="Desk power" @click="flip">
          <span class="text-left">
            <span class="panel-title block">Desk</span>
            <span class="block text-xs text-muted">{{ progress.desk ? 'On' : 'Off' }}</span>
          </span>
          <span class="desk-toggle" aria-hidden="true"><span /></span>
        </button>
      </ElectricSparks>
    </header>

    <main>
      <h2 class="panel-title mb-2.5">Training</h2>
      <ol class="grid gap-3.5 md:grid-cols-4 lg:grid-cols-6">
        <li v-for="(l, i) in TRAINING" :key="l.id" class="lesson-item" :data-live="i > 0 && done(TRAINING[i - 1]!.id)">
          <button type="button" class="lesson panel flex size-full items-center gap-3 p-3 text-left md:flex-col md:items-start md:gap-2.5" @click="progress.desk = true; emit('play', l.id)">
            <span class="flex items-center md:w-full md:justify-between">
              <span class="well flex size-8 shrink-0 items-center justify-center"><UIcon :name="l.training!.icon" class="size-4" :class="l.id === next ? 'text-primary' : 'text-highlighted'" /></span>
              <UIcon v-if="done(l.id)" name="i-lucide-check" class="hidden size-4 text-success md:block" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-sm leading-5 font-medium text-highlighted">{{ l.title }}<span class="sr-only">{{ done(l.id) ? ', done' : '' }}</span></span>
              <span class="block text-xs/4.5 text-muted">{{ l.tagline }}</span>
            </span>
            <UIcon v-if="done(l.id)" name="i-lucide-check" class="size-4 shrink-0 text-success md:hidden" />
          </button>
        </li>
      </ol>
      <h2 class="panel-title mt-6 mb-2.5">Shifts</h2>
      <ul class="grid gap-3 md:grid-cols-2">
        <li v-for="l in SHIFTS" :key="l.id">
          <ElectricSparks ref="shifts" target=".shift" class="h-full w-full">
            <button type="button" class="shift panel flex size-full flex-col p-1.5 text-left" @click="progress.desk = true; emit('play', l.night ? `${NIGHT_ID}/${progress.nights.night}` : l.id)">
              <span class="shift-board well block w-full p-3" aria-hidden="true">
                <svg :viewBox="`0 0 ${l.size.wide[0] * 40} ${l.size.wide[1] * 36}`" class="block h-28 w-full md:h-36">
                  <CableLayer :level="l" layout="wide" :ux="40" :uy="36" :lit="progress.desk" />
                  <rect v-for="n in l.nodes" :key="n.id" :x="n.at.wide[0] * 40 - (n.kind === 'load' ? 24 : 13)" :y="n.at.wide[1] * 36 - 12" :width="n.kind === 'load' ? 48 : 26" height="24" :rx="n.kind === 'selector' || n.kind === 'bus' ? 12 : 7" class="shift-node" />
                </svg>
              </span>
              <span class="flex w-full flex-1 flex-col px-2.5 pt-3 pb-2">
                <span class="flex items-center justify-between gap-3">
                  <span class="text-sm leading-5 font-medium text-highlighted">{{ l.title }}</span>
                  <span class="flex gap-2 pr-0.5" role="img" :aria-label="`${progress.levels[l.id]?.lamps ?? 0} of 3 lamps`">
                    <span v-for="i in 3" :key="i" class="lamp size-2" :class="{ 'lamp-on': i <= (progress.levels[l.id]?.lamps ?? 0) }" />
                  </span>
                </span>
                <span class="mt-0.5 text-[13px]/5 text-muted">{{ l.tagline }}</span>
                <span class="mt-auto flex items-center gap-1.5 pt-3.5 text-xs font-medium text-highlighted">
                  <UIcon name="i-lucide-play" class="size-3.5" :class="l.id === next && 'text-primary'" />{{ l.night ? `Night ${progress.nights.night}` : progress.levels[l.id]?.lamps ? 'Run again' : 'Start shift' }}
                  <span v-if="l.night && topScore" class="ml-auto font-normal tabular-nums text-muted">Best score {{ points(topScore) }}</span>
                  <span v-if="progress.levels[l.id]?.lamps && !l.clock" class="ml-auto font-normal tabular-nums text-muted">Best {{ clock(progress.levels[l.id]!.time) }}</span>
                </span>
              </span>
            </button>
          </ElectricSparks>
        </li>
      </ul>
    </main>

    <footer class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div class="flex flex-wrap gap-x-10 gap-y-3">
        <USwitch v-model="progress.sound" label="Sound" description="Press M to turn it on or off anywhere." />
        <USwitch v-model="progress.relaxed" label="Half speed" description="Gives you twice the time for everything." />
      </div>
      <HoldButton v-if="started" label="Hold to clear progress" confirmed-label="Progress cleared" confirmed-text="Progress cleared" icon="i-lucide-eraser" size="sm" color="neutral" variant="ghost" @confirm="clearProgress" />
    </footer>
  </div>
</template>

<style>
.desk {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 0.6rem 0.8rem 0.6rem 0.9rem;
  cursor: pointer;
}

.desk-toggle {
  position: relative;
  width: 40px;
  height: 24px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.16);
  transition: background-color 180ms ease;
}
.desk-toggle > span {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
  transition: translate 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
[aria-checked="true"] > .desk-toggle { background: var(--ui-success); }
[aria-checked="true"] > .desk-toggle > span { translate: 16px 0; }

.lesson-item { position: relative; }
.lesson-item:not(:first-child)::before {
  content: "";
  position: absolute;
  background: var(--pw-dead);
  inset: -14px auto auto 28px;
  width: 1.5px;
  height: 14px;
}
.lesson-item[data-live="true"]::before { background: var(--pw-blue); }
@media (min-width: 48rem) {
  .lesson-item:not(:first-child)::before { inset: 28px auto auto -14px; width: 14px; height: 1.5px; }
}
@media (min-width: 48rem) and (max-width: 63.99rem) {
  .lesson-item:nth-child(4n + 1)::before { display: none; }
}
@media (min-width: 64rem) {
  .lesson-item:nth-child(6n + 1)::before { display: none; }
}

.lesson, .shift { cursor: pointer; transition: box-shadow 200ms ease; }
.lesson:hover, .shift:hover, .desk:hover { box-shadow: var(--pw-raise); }
.desk:focus-visible, .lesson:focus-visible, .shift:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 3px; }
.shift-board { background: radial-gradient(circle, rgb(255 255 255 / 0.05) 1px, transparent 1.2px) 0 0 / 16px 16px, var(--pw-soft); }
.shift-node { fill: var(--pw-box); stroke: rgb(255 255 255 / 0.22); }
</style>
