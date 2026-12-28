<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { points, stamp } from '../composables/clock'
import { progress } from '../composables/progress'
import { createGame, provideGame } from '../composables/useGame'
import { useSound } from '../composables/useSound'
import { timeOf } from '../sim/engine'
import { scoreOf } from '../sim/score'
import type { LevelDef } from '../sim/types'
import BriefingDialog from './BriefingDialog.vue'
import EventLog from './EventLog.vue'
import GuideCoach from './GuideCoach.vue'
import InspectorPanel from './InspectorPanel.vue'
import LoadTimeline from './LoadTimeline.vue'
import MimicBoard from './MimicBoard.vue'
import ReportDialog from './ReportDialog.vue'
import SupplyRouter from './SupplyRouter.vue'

const props = defineProps<{ level: LevelDef, next?: LevelDef }>()
const emit = defineEmits<{ leave: [], next: [], open: [id: string] }>()

const game = createGame(props.level)
provideGame(game)
useSound(game)
const { state, phase, start, togglePause } = game

const inspector = useTemplateRef<InstanceType<typeof InspectorPanel>>('inspector')

const hints = ref(0)
function hint() {
  hints.value = Math.min(props.level.hints.length, hints.value + 1)
}

// The report waits a moment, so the last thing that happened on the board can be seen
const reported = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
const off = game.on((e) => {
  if (e.type === 'won' || e.type === 'lost') timer = setTimeout(() => (reported.value = true), e.type === 'won' ? 500 : 1400)
})

function restart() {
  clearTimeout(timer)
  reported.value = false
  start()
  // The dialog that had the focus is gone; the board is where the work is
  if (!game.lesson.value) void nextTick(() => document.querySelector<HTMLElement>('[data-part]')?.focus({ preventScroll: true }))
}

// On a small screen the details panel floats over the board: keep the chosen part clear of it
watch(game.selected, async (selection) => {
  // The guide does its own scrolling
  if (game.lesson.value) return
  await nextTick()
  const panel = document.querySelector('.inspector')
  const part = selection && document.querySelector(`[data-part="${selection.id}"]`)
  if (!panel || !part || getComputedStyle(panel).position !== 'sticky') return
  const hidden = part.getBoundingClientRect().bottom + 16 - panel.getBoundingClientRect().top
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (hidden > 0) window.scrollBy({ top: hidden, behavior: calm ? 'auto' : 'smooth' })
})

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
  if (e.key.toLowerCase() === 'p') togglePause()
}

function onHide() {
  if (document.hidden && phase.value === 'running') togglePause()
}

onMounted(() => {
  window.scrollTo(0, 0)
  if (props.level.training) restart()
  window.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onHide)
})
onBeforeUnmount(() => {
  off()
  clearTimeout(timer)
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onHide)
})
</script>

<template>
  <div class="level relative mx-auto flex min-h-dvh max-w-400 flex-col gap-2.5 overflow-clip p-2.5 sm:p-3.5 min-[1200px]:h-dvh" :class="level.clock ? 'min-[1200px]:min-h-205' : 'min-[1200px]:min-h-190'">
    <header class="flex items-center sm:gap-1.5">
      <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" aria-label="Back to the desk" @click="emit('leave')" />
      <h1 class="mr-2 min-w-0 truncate text-sm leading-6 sm:text-[15px] sm:leading-6 font-medium text-highlighted">
        <template v-if="level.night"><span class="max-sm:hidden">{{ level.title }}</span><span class="sm:hidden">Night</span> {{ level.night.number }}</template>
        <template v-else>{{ level.title }}</template>
      </h1>
      <span v-if="level.night" class="pill shrink-0 tabular-nums max-sm:bg-transparent max-sm:px-0" aria-label="Score" role="status" aria-live="off"><UIcon name="i-lucide-trophy" class="size-3 shrink-0 max-[389px]:hidden" />{{ points(scoreOf(level, state).total) }}</span>
      <span class="ml-auto flex items-center rounded-lg sm:gap-1.5" data-guide="clock">
        <span class="min-w-12 pr-1 text-right text-[15px] font-medium tabular-nums text-highlighted" role="timer" :aria-label="`${level.clock ? 'Time' : 'Shift time'} ${stamp(level, timeOf(state))}`">{{ stamp(level, timeOf(state)) }}</span>
        <UButton
          :label="progress.relaxed ? '½×' : '1×'"
          color="neutral"
          :variant="progress.relaxed ? 'subtle' : 'ghost'"
          class="tabular-nums"
          :aria-pressed="progress.relaxed"
          aria-label="Half speed"
          title="Half speed"
          @click="progress.relaxed = !progress.relaxed"
        />
        <UButton
          :icon="phase === 'paused' ? 'i-lucide-play' : 'i-lucide-pause'"
          color="neutral"
          variant="ghost"
          :disabled="phase !== 'running' && phase !== 'paused'"
          :aria-label="phase === 'paused' ? 'Resume' : 'Pause'"
          :title="phase === 'paused' ? 'Resume (P)' : 'Pause (P)'"
          @click="togglePause"
        />
      </span>
      <UButton
        :icon="progress.sound ? 'i-lucide-volume-2' : 'i-lucide-volume-x'"
        color="neutral"
        variant="ghost"
        :aria-pressed="progress.sound"
        aria-label="Sound"
        :title="progress.sound ? 'Sound off (M)' : 'Sound on (M)'"
        @click="progress.sound = !progress.sound"
      />
      <UButton icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" aria-label="Restart the shift" title="Restart the shift" @click="restart" />
    </header>

    <div class="grid flex-1 gap-2.5 max-[1199px]:content-start min-[1200px]:min-h-0 min-[1200px]:grid-cols-[minmax(0,1fr)_clamp(19rem,25vw,20rem)]">
      <main class="flex min-h-0 min-w-0 flex-col gap-2.5">
        <MimicBoard class="min-h-0 flex-1" @inspect="inspector?.focus()" />
        <LoadTimeline class="shrink-0" data-guide="load" />
      </main>

      <aside class="aside flex min-h-0 flex-col gap-2.5 max-[1199px]:contents min-[1200px]:overflow-y-auto">
        <InspectorPanel ref="inspector" class="inspector shrink-0" data-guide="details" />
        <SupplyRouter class="shrink-0" data-guide="order" />
        <section class="panel shrink-0 px-4 py-3" aria-labelledby="hints-title" data-guide="hints">
          <div class="flex items-center justify-between gap-3">
            <h2 id="hints-title" class="panel-title">Hints</h2>
            <UButton
              v-if="hints < level.hints.length"
              :label="hints ? 'Next hint' : 'Show a hint'"
              icon="i-lucide-lightbulb"
              size="xs"
              color="neutral"
              variant="soft"
              @click="hint"
            />
          </div>
          <ol v-if="hints" class="mt-2 space-y-2" aria-live="polite">
            <li v-for="h in level.hints.slice(0, hints)" :key="h">{{ h }}</li>
          </ol>
        </section>
        <EventLog class="min-h-32 flex-1" data-guide="log" />
      </aside>
    </div>

    <BriefingDialog v-if="phase === 'briefing' && !level.training" :level="level" @start="restart" @leave="emit('leave')" @open="emit('open', $event)" />
    <ReportDialog v-if="phase === 'over' && reported" :next="next" @retry="restart" @next="emit('next')" @leave="emit('leave')" />
    <GuideCoach v-if="level.training" />
  </div>
</template>

<style>
/* Room for the panels' hairline shadows inside the scrolling column */
@media (min-width: 1200px) {
  .aside { margin: -2px; padding: 2px; scrollbar-width: thin; }
}

/* On small screens the part in hand stays within reach of the thumb */
@media (max-width: 1199px) {
  .level button[data-slot="base"] {
    min-width: 2.5rem;
    min-height: 2.5rem;
    justify-content: center;
  }

  .inspector {
    position: sticky;
    z-index: 30;
    bottom: 10px;
    background: #232326;
    box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.16), 0 -8px 30px 4px rgb(0 0 0 / 0.6);
  }
}
</style>
