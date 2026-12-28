<script setup lang="ts">
import { computed } from 'vue'
import { progress } from '../composables/progress'
import { levelById, numberOf } from '../levels'
import type { LevelDef } from '../sim/types'
import DeskDialog from './DeskDialog.vue'

const props = defineProps<{ level: LevelDef }>()
const emit = defineEmits<{ start: [], leave: [], open: [id: string] }>()

/** The training for this shift, as long as it has not been done */
const training = computed(() => props.level.prepare && !progress.levels[props.level.prepare]?.lamps ? levelById(props.level.prepare) : undefined)
</script>

<template>
  <DeskDialog labelledby="briefing-title" @cancel="emit('leave')">
    <p class="text-xs text-muted">{{ numberOf(level) }}</p>
    <h1 id="briefing-title" class="mt-0.5 text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted">{{ level.title }}</h1>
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
