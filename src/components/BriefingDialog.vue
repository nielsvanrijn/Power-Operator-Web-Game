<script setup lang="ts">
import { computed } from 'vue'
import { points } from '../composables/clock'
import { progress } from '../composables/progress'
import { levelById, numberOf } from '../levels'
import { LAST_NIGHT, NIGHT_ID } from '../levels/night-shift'
import type { LevelDef } from '../sim/types'
import DeskDialog from './DeskDialog.vue'

const props = defineProps<{ level: LevelDef }>()
const emit = defineEmits<{ start: [], leave: [], open: [id: string] }>()

/** The training for this shift, as long as it has not been done */
const training = computed(() => props.level.prepare && !progress.levels[props.level.prepare]?.lamps ? levelById(props.level.prepare) : undefined)
const best = computed(() => props.level.night && progress.nights.scores[props.level.night.number])
</script>

<template>
  <DeskDialog labelledby="briefing-title" @cancel="emit('leave')">
    <p class="text-xs text-muted">{{ numberOf(level) }}</p>
    <h1 id="briefing-title" class="mt-0.5 text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted">{{ level.title }}</h1>
    <div v-if="level.night" class="well mt-4 flex items-center gap-2 p-1.5" role="group" aria-label="Choose a night">
      <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Previous night" :disabled="level.night.number === 1" @click="emit('open', `${NIGHT_ID}/${level.night.number - 1}`)" />
      <p class="min-w-0 flex-1 text-center text-[13px]/5 tabular-nums">
        <b class="font-medium text-highlighted">Night {{ level.night.number }}, {{ level.night.temper.toLowerCase() }}</b>
        <span class="block text-xs text-muted">{{ best === undefined ? 'Not played yet' : `Best score ${points(best)}` }}</span>
      </p>
      <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Next night" :disabled="level.night.number === LAST_NIGHT" @click="emit('open', `${NIGHT_ID}/${level.night.number + 1}`)" />
    </div>
    <p v-for="p in level.briefing" :key="p" class="mt-3 text-sm/6">{{ p }}</p>
    <div v-if="level.lesson" class="well mt-5 px-4 py-3">
      <h2 class="panel-title">{{ level.lesson.title }}</h2>
      <p class="mt-1 text-[13px]/5.5 text-default">{{ level.lesson.text }}</p>
    </div>
    <p v-if="level.number === 1" class="mt-4 text-xs/5 text-muted">
      Press a part to work it. With the keyboard: Tab or arrow keys to move over the board, Enter to press, P to pause, M for sound.
    </p>
    <p v-if="training" class="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px]/5">
      <span>New here? <b class="font-medium text-highlighted">{{ training.title }}</b> explains the parts of this shift.</span>
      <UButton label="Do the training first" :icon="training.training!.icon" size="sm" color="neutral" variant="subtle" @click="emit('open', training.id)" />
    </p>
    <div class="mt-6 flex flex-wrap gap-2">
      <UButton label="Start the shift" icon="i-lucide-play" size="lg" color="neutral" autofocus @click="emit('start')" />
      <UButton label="Back to the desk" size="lg" color="neutral" variant="ghost" @click="emit('leave')" />
    </div>
  </DeskDialog>
</template>
