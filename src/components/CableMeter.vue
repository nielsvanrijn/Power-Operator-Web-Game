<script setup lang="ts">
import { computed } from 'vue'
import FireEmbers from '../effects/fire-embers/FireEmbers.vue'
import InkSmoke from '../effects/ink-smoke/InkSmoke.vue'
import { FIRE_AT } from '../sim/engine'
import type { LineState } from '../sim/types'

const props = defineProps<{ line: LineState, capacity: number }>()

const load = computed(() => Math.round(Math.abs(props.line.flow)))
const over = computed(() => Math.abs(props.line.flow) > props.capacity * 1.000001)
// Steps rather than a running value: each change restarts work inside the effects
const smoke = computed(() => props.line.burnt ? 0.6 : props.line.heat > 1.6 ? 1 : props.line.heat > 1 ? 0.6 : 0)
const fire = computed(() => props.line.burnt ? 0.35 : props.line.damage > 0.7 ? 1 : props.line.damage > FIRE_AT ? 0.65 : 0)
</script>

<template>
  <InkSmoke :drift="smoke" color="#cfc9bb" :spread="60">
    <FireEmbers :smoulder="fire" :spread="34">
      <span class="meter block w-24 rounded-[5px] px-1.5 py-1 text-center" :class="{ 'meter-over': over || line.burnt }">
        <span class="flex items-center justify-center gap-1 font-mono text-[11.5px] leading-none whitespace-nowrap">
          <UIcon v-if="over || line.burnt" name="i-lucide-triangle-alert" class="size-3 shrink-0" />
          <template v-if="line.burnt">Burnt</template>
          <template v-else><b class="text-highlighted">{{ load }}</b><span class="text-muted">/{{ capacity }} A</span></template>
        </span>
        <span class="mt-1 block h-1 overflow-hidden rounded-full bg-black/50" aria-hidden="true">
          <span class="meter-fill block h-full" :style="{ width: `${Math.min(1, Math.abs(line.flow) / capacity) * 100}%` }" />
        </span>
      </span>
    </FireEmbers>
  </InkSmoke>
</template>

<style>
.meter {
  background: linear-gradient(#0a100e, #17201d);
  box-shadow: inset 0 0 0 1px #8a6c3c, inset 0 3px 5px rgb(0 0 0 / 0.7), 0 3px 6px -1px rgb(0 0 0 / 0.6);
}

.meter-over {
  color: var(--alarm);
  box-shadow: inset 0 0 0 2px var(--alarm);
}

.meter-fill {
  background: var(--live);
  transition: width 0.2s;
}

.meter-over .meter-fill { background: repeating-linear-gradient(135deg, var(--alarm) 0 3px, #7c2f1f 3px 6px); }
</style>
