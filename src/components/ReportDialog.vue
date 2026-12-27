<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { clock } from '../composables/clock'
import { explainLoss } from '../composables/messages'
import { useGame } from '../composables/useGame'
import Fireworks from '../effects/fireworks/Fireworks.vue'
import { grade, timeOf } from '../sim/engine'
import DeskDialog from './DeskDialog.vue'

defineProps<{ hasNext: boolean }>()
const emit = defineEmits<{ retry: [], next: [], leave: [] }>()

const { level, state } = useGame()
const won = state.value.status === 'won'
const result = grade(level, state.value)
const loss = state.value.loss && explainLoss(level, state.value.loss)
const time = timeOf(state.value)

const rows = computed(() => [
  { done: true, text: 'Shift completed' },
  { done: result.clean, text: level.allowedTrips ? `No more than ${level.allowedTrips} trip` : 'No trips or blown fuses', detail: `${state.value.trips} ${state.value.trips === 1 ? 'trip' : 'trips'}` },
  { done: result.fast, text: `Within ${clock(level.par)}`, detail: clock(time) },
])

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const timers: ReturnType<typeof setTimeout>[] = []
onMounted(() => {
  if (!won) return
  timers.push(setTimeout(() => fireworks.value?.trigger(undefined, { preset: 'celebrate' }), 350))
  if (result.lamps === 3) timers.push(setTimeout(() => fireworks.value?.trigger(undefined, { preset: 'rocket' }), 1900))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <DeskDialog labelledby="report-title" @cancel="emit('leave')">
    <template v-if="won">
      <div class="-mx-5 -mt-5 sm:-mx-7 sm:-mt-7">
        <Fireworks ref="fireworks" class="w-full">
        <div class="flex w-full items-end justify-between gap-4 rounded-t-[10px] px-5 pt-5 sm:px-7 sm:pt-7">
          <div>
            <p class="text-sm text-muted">Shift {{ level.number }}, {{ level.title }}</p>
            <h1 id="report-title" class="sign mt-1 text-4xl leading-none text-highlighted">Shift completed</h1>
          </div>
          <span class="flex gap-1.5" role="img" :aria-label="`${result.lamps} of 3 lamps`">
            <span v-for="i in 3" :key="i" class="lamp size-7" :class="{ 'lamp-on': i <= result.lamps }" />
          </span>
        </div>
      </Fireworks>
      </div>
      <ul class="mt-6 divide-y divide-default rounded-md bg-(--well) px-4">
        <li v-for="r in rows" :key="r.text" class="flex items-center gap-2.5 py-2.5 text-sm">
          <UIcon :name="r.done ? 'i-lucide-check' : 'i-lucide-minus'" class="size-4 shrink-0" :class="r.done ? 'text-primary' : 'text-dimmed'" />
          <span :class="r.done ? 'text-highlighted' : 'text-muted'">{{ r.text }}</span>
          <span v-if="r.detail" class="ml-auto text-[13px] tabular-nums text-muted">{{ r.detail }}</span>
        </li>
      </ul>
    </template>
    <template v-else>
      <p class="text-sm text-muted">Shift {{ level.number }}, {{ level.title }}</p>
      <h1 id="report-title" class="sign mt-1 flex items-center gap-2.5 text-4xl leading-none text-highlighted">
        <UIcon name="i-lucide-octagon-alert" class="size-8 shrink-0 text-error" />{{ loss!.title }}
      </h1>
      <p class="mt-4 text-[15px]/6">{{ loss!.cause }}</p>
      <div class="mt-4 rounded-md bg-(--well) p-4">
        <h2 class="sign text-lg leading-none text-primary">Next time</h2>
        <p class="mt-2 text-sm/5.5">{{ loss!.tip }}</p>
      </div>
    </template>
    <div class="mt-6 flex flex-wrap gap-2">
      <UButton v-if="won && hasNext" label="Next shift" trailing-icon="i-lucide-arrow-right" size="lg" autofocus @click="emit('next')" />
      <UButton :label="won ? 'Run it again' : 'Try again'" icon="i-lucide-rotate-ccw" size="lg" :color="won && hasNext ? 'neutral' : 'primary'" :variant="won && hasNext ? 'subtle' : 'solid'" :autofocus="!(won && hasNext)" @click="emit('retry')" />
      <UButton label="Back to the desk" size="lg" color="neutral" variant="ghost" @click="emit('leave')" />
    </div>
  </DeskDialog>
</template>

<style>
.lamp {
  display: inline-block;
  border-radius: 50%;
  border: 2px solid transparent;
  background: radial-gradient(circle at 35% 25%, rgb(255 255 255 / 0.35), transparent 40%) padding-box, linear-gradient(#141b18, #2b3833) padding-box, var(--brass) border-box;
}

.lamp-on {
  background: radial-gradient(circle at 35% 25%, #fffdf2, transparent 38%) padding-box, radial-gradient(circle at 50% 95%, #ffe9a3, transparent 60%) padding-box, linear-gradient(#c47d12, #ffc13d) padding-box, var(--brass) border-box;
  box-shadow: 0 0 14px -1px var(--live);
}
</style>
