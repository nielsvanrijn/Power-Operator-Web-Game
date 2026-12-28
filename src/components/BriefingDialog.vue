<script setup lang="ts">
import { numberOf } from '../levels'
import type { LevelDef } from '../sim/types'
import DeskDialog from './DeskDialog.vue'

defineProps<{ level: LevelDef }>()
const emit = defineEmits<{ start: [], leave: [] }>()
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
    <div class="mt-6 flex flex-wrap gap-2">
      <UButton label="Start the shift" icon="i-lucide-play" size="lg" color="neutral" autofocus @click="emit('start')" />
      <UButton label="Back to the desk" size="lg" color="neutral" variant="ghost" @click="emit('leave')" />
    </div>
  </DeskDialog>
</template>
