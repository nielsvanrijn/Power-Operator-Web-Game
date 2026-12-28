<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { clock } from '../composables/clock'
import { progress } from '../composables/progress'
import { createGame, provideGame } from '../composables/useGame'
import { timeOf } from '../sim/engine'
import type { LevelDef } from '../sim/types'
import BriefingDialog from './BriefingDialog.vue'
import EventLog from './EventLog.vue'
import InspectorPanel from './InspectorPanel.vue'
import LoadTimeline from './LoadTimeline.vue'
import MimicBoard from './MimicBoard.vue'
import ReportDialog from './ReportDialog.vue'
import SupplyRouter from './SupplyRouter.vue'

const props = defineProps<{ level: LevelDef, hasNext: boolean }>()
const emit = defineEmits<{ leave: [], next: [] }>()

const game = createGame(props.level)
provideGame(game)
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
  void nextTick(() => document.querySelector<HTMLElement>('[data-part]')?.focus({ preventScroll: true }))
}

// On a small screen the details panel floats over the board: keep the chosen part clear of it
watch(game.selected, async (selection) => {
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
  <div class="level mx-auto flex min-h-dvh max-w-400 flex-col gap-2.5 overflow-clip p-2.5 sm:p-3.5 min-[1080px]:h-dvh min-[1080px]:min-h-190">
    <header class="flex items-center gap-1 sm:gap-1.5">
      <UButton icon="i-lucide-arrow-left" color="neutral" variant="ghost" aria-label="Back to the desk" @click="emit('leave')" />
      <h1 class="min-w-0 truncate text-[15px] leading-6 font-medium text-highlighted">
        {{ level.title }}
      </h1>
      <span class="ml-auto min-w-12 pr-1 text-right text-[15px] font-medium tabular-nums text-highlighted" role="timer" :aria-label="`Shift time ${clock(timeOf(state))}`">{{ clock(timeOf(state)) }}</span>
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
      <UButton icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" aria-label="Restart the shift" title="Restart the shift" @click="restart" />
    </header>

    <div class="grid flex-1 gap-2.5 max-[1079px]:content-start min-[1080px]:min-h-0 min-[1080px]:grid-cols-[minmax(0,1fr)_20rem]">
      <main class="flex min-h-0 min-w-0 flex-col gap-2.5">
        <div class="relative flex min-h-0 flex-1">
          <MimicBoard @inspect="inspector?.focus()" />
          <div v-if="phase === 'paused'" class="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3 max-[1079px]:top-14 max-[1079px]:bottom-auto">
            <span class="flex items-center gap-2 rounded-lg bg-(--ui-text-highlighted) px-3 py-1.5 font-medium text-black shadow-lg">
              <UIcon name="i-lucide-pause" class="size-4" />Clock paused. You can still work the board.
            </span>
          </div>
        </div>
        <LoadTimeline class="shrink-0" />
      </main>

      <aside class="aside flex min-h-0 flex-col gap-2.5 max-[1079px]:contents min-[1080px]:overflow-y-auto">
        <InspectorPanel ref="inspector" class="inspector shrink-0" />
        <SupplyRouter class="shrink-0" />
        <section class="panel shrink-0 px-4 py-3" aria-labelledby="hints-title">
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
        <EventLog class="min-h-32 flex-1" />
      </aside>
    </div>

    <BriefingDialog v-if="phase === 'briefing'" :level="level" @start="restart" @leave="emit('leave')" />
    <ReportDialog v-if="phase === 'over' && reported" :has-next="hasNext" @retry="restart" @next="emit('next')" @leave="emit('leave')" />
  </div>
</template>

<style>
/* Room for the panels' hairline shadows inside the scrolling column */
@media (min-width: 1080px) {
  .aside { margin: -2px; padding: 2px; scrollbar-width: thin; }
}

/* On small screens the part in hand stays within reach of the thumb */
@media (max-width: 1079px) {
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
