<script setup lang="ts">
import { computed } from 'vue'
import { nodeLabel } from '../composables/messages'
import { useGame } from '../composables/useGame'
import { objectiveMet } from '../sim/engine'
import type { Objective } from '../sim/types'

const { level, state } = useGame()

function text(o: Objective) {
  if (o.kind === 'supply') return `Power to the ${nodeLabel(level, o.load).toLowerCase()}`
  return o.kind === 'repair' ? 'Repair the leaking box' : 'All boxes back in service'
}

const list = computed(() => level.objectives.map(o => ({ text: text(o), met: objectiveMet(state.value, o) })))
</script>

<template>
  <section class="panel p-4" aria-labelledby="objectives-title">
    <h2 id="objectives-title" class="sign text-lg leading-none text-highlighted">Work order</h2>
    <ul class="mt-3 grid gap-x-4 gap-y-2 sm:max-[1079px]:grid-cols-2">
      <li v-for="o in list" :key="o.text" class="flex items-start gap-2 text-sm/5" :class="o.met ? 'text-highlighted' : 'text-default'">
        <UIcon :name="o.met ? 'i-lucide-square-check' : 'i-lucide-square'" class="mt-0.5 size-4 shrink-0" :class="o.met ? 'text-primary' : 'text-dimmed'" />
        {{ o.text }}<span class="sr-only">{{ o.met ? ', done' : ', open' }}</span>
      </li>
    </ul>
    <p class="mt-3 text-[13px]/5 text-muted">Then keep everything stable for {{ level.hold }} seconds.</p>
  </section>
</template>
