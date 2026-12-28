<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { clock, minutesLabel, points, timeOfDay } from '../composables/clock'
import { explainLoss } from '../composables/messages'
import { useGame } from '../composables/useGame'
import Fireworks from '../effects/fireworks/Fireworks.vue'
import { numberOf } from '../levels'
import { grade, tankOf, timeOf } from '../sim/engine'
import { flywheelOf } from '../sim/frequency'
import { goalPoints, scoreOf } from '../sim/score'
import type { LevelDef } from '../sim/types'
import DeskDialog from './DeskDialog.vue'
import ScoreCard from './ScoreCard.vue'

const props = defineProps<{ next?: LevelDef }>()
const emit = defineEmits<{ retry: [], next: [], leave: [] }>()

const { level, state } = useGame()
const won = state.value.status === 'won'
const result = grade(level, state.value)
const loss = state.value.loss && explainLoss(level, state.value.loss)
const time = timeOf(state.value)

const done = level.training ? 'Training completed' : 'Shift completed'
const onward = computed(() => props.next?.training ? 'Next training' : level.night ? 'Next night' : level.training ? 'Go to the shifts' : 'Next shift')

/** What the third lamp is for */
const third = computed(() => {
  const { waiting, ready, spare } = level.clock ?? {}
  if (level.night) return { text: `At least ${points(goalPoints(level))} points`, detail: points(scoreOf(level, state.value).total) }
  if (spare !== undefined) {
    const tank = tankOf(level)!
    const { charge } = state.value.stores[tank.id]!
    const share = (amount: number) => `${Math.floor(amount / tank.capacity * 100)} %`
    return tank.kind === 'chiller' ? { text: `At least ${spare} l of coolant left`, detail: `${Math.floor(charge)} l` } : { text: `At least ${share(spare)} of the fuel left`, detail: share(charge) }
  }
  if (waiting !== undefined) return { text: `Customers waited ${minutesLabel(waiting)} at most`, detail: minutesLabel(state.value.waited) }
  if (ready !== undefined) return { text: `Every job done by ${timeOfDay(ready)}`, detail: timeOfDay(state.value.readyAt!) }
  return { text: `Within ${clock(level.par)}`, detail: clock(time) }
})
/** What clean work asks for, and how it went */
const clean = computed(() => {
  const { trips, wasted, strayed } = state.value
  if (flywheelOf(level)) return { text: 'No trips, always between 49 and 51 Hz', detail: strayed ? `${minutesLabel(Math.ceil(strayed))} outside` : count(trips) }
  return {
    text: level.loose ? 'No trips, no clamp wasted' : level.allowedTrips ? `No more than ${count(level.allowedTrips)}` : 'No trips or blown fuses',
    detail: wasted ? `${count(trips)}, ${wasted} wasted` : count(trips),
  }
})
const count = (n: number) => level.fuseStock ? `${n} blown ${n === 1 ? 'fuse' : 'fuses'}` : `${n} ${n === 1 ? 'trip' : 'trips'}`
const rows = computed(() => level.training ? level.training.learned.map(text => ({ done: true, text, detail: undefined })) : [
  { done: true, text: 'Shift completed', detail: undefined },
  { done: result.clean, ...clean.value },
  { done: result.fast, ...third.value },
])

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const timers: ReturnType<typeof setTimeout>[] = []
onMounted(() => {
  if (!won) return
  timers.push(setTimeout(() => fireworks.value?.trigger(undefined, { preset: 'celebrate' }), 350))
  if (result.lamps === 3 && !level.training) timers.push(setTimeout(() => fireworks.value?.trigger(undefined, { preset: 'rocket' }), 1900))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <DeskDialog labelledby="report-title" @cancel="emit('leave')">
    <template v-if="won">
      <div class="-mx-5 -mt-5 sm:-mx-7 sm:-mt-7">
        <Fireworks ref="fireworks" class="w-full">
        <div class="flex w-full items-end justify-between gap-4 rounded-t-[14px] px-5 pt-5 sm:px-7 sm:pt-7">
          <div>
            <p class="text-xs text-muted">{{ numberOf(level) }}, {{ level.title }}</p>
            <h1 id="report-title" class="mt-0.5 text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted">{{ done }}</h1>
          </div>
          <span v-if="!level.training" class="flex gap-2.5 pb-2.5" role="img" :aria-label="`${result.lamps} of 3 lamps`">
            <span v-for="i in 3" :key="i" class="lamp size-3.5" :class="{ 'lamp-on': i <= result.lamps }" />
          </span>
        </div>
      </Fireworks>
      </div>
      <ul class="well mt-5 divide-y divide-white/8 px-4">
        <li v-for="r in rows" :key="r.text" class="flex items-center gap-2.5 py-2.5 text-[13px]">
          <UIcon :name="r.done ? 'i-lucide-check' : 'i-lucide-minus'" class="size-4 shrink-0" :class="r.done ? 'text-success' : 'text-dimmed'" />
          <span :class="r.done ? 'text-highlighted' : 'text-muted'">{{ r.text }}</span>
          <span v-if="r.detail" class="ml-auto text-[13px] tabular-nums text-muted">{{ r.detail }}</span>
        </li>
      </ul>
    </template>
    <template v-else>
      <p class="text-xs text-muted">{{ numberOf(level) }}, {{ level.title }}</p>
      <h1 id="report-title" class="mt-0.5 flex items-center gap-2 text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted">
        <UIcon name="i-lucide-octagon-alert" class="size-6 shrink-0 text-error" />{{ loss!.title }}
      </h1>
      <p class="mt-3 text-sm/6">{{ loss!.cause }}</p>
      <div class="well mt-4 px-4 py-3">
        <h2 class="panel-title">Next time</h2>
        <p class="mt-1 text-[13px]/5.5">{{ loss!.tip }}</p>
      </div>
    </template>
    <ScoreCard v-if="level.night" />
    <div class="mt-6 flex flex-wrap gap-2">
      <UButton v-if="won && next" :label="onward" trailing-icon="i-lucide-arrow-right" size="lg" color="neutral" autofocus @click="emit('next')" />
      <UButton :label="won ? 'Run it again' : 'Try again'" icon="i-lucide-rotate-ccw" size="lg" color="neutral" :variant="won && next ? 'subtle' : 'solid'" :autofocus="!(won && next)" @click="emit('retry')" />
      <UButton label="Back to the desk" size="lg" color="neutral" variant="ghost" @click="emit('leave')" />
    </div>
  </DeskDialog>
</template>

<style>
.lamp {
  display: inline-block;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.14);
}
.lamp-on { background: #ffd166; box-shadow: 0 0 0 3px rgb(255 209 102 / 0.18), 0 0 14px rgb(255 209 102 / 0.45); }
</style>
