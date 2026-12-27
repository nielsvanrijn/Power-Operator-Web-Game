<script setup lang="ts">
import type { LevelDef } from '../sim/types'
import DeskDialog from './DeskDialog.vue'

defineProps<{ level: LevelDef }>()
const emit = defineEmits<{ start: [], leave: [] }>()
</script>

<template>
  <DeskDialog labelledby="briefing-title" @cancel="emit('leave')">
    <p class="text-sm text-muted">Shift {{ level.number }}</p>
    <h1 id="briefing-title" class="sign mt-1 text-4xl leading-none text-highlighted">{{ level.title }}</h1>
    <p v-for="p in level.briefing" :key="p" class="mt-4 text-[15px]/6">{{ p }}</p>
    <div class="mt-5 rounded-md bg-(--well) p-4">
      <h2 class="sign text-lg leading-none text-primary">{{ level.lesson.title }}</h2>
      <p class="mt-2 text-sm/5.5 text-default">{{ level.lesson.text }}</p>
    </div>
    <p v-if="level.number === 1" class="mt-4 text-[13px]/5 text-muted">
      Press a part to work it. With the keyboard: Tab or arrow keys to move over the board, Enter to press, P to pause.
    </p>
    <div class="mt-6 flex flex-wrap gap-2">
      <UButton label="Start the shift" icon="i-lucide-play" size="lg" autofocus @click="emit('start')" />
      <UButton label="Back to the desk" size="lg" color="neutral" variant="ghost" @click="emit('leave')" />
    </div>
  </DeskDialog>
</template>
