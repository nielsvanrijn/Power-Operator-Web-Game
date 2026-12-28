<script setup lang="ts">
import { computed } from 'vue'
import FireEmbers from '../effects/fire-embers/FireEmbers.vue'
import InkSmoke from '../effects/ink-smoke/InkSmoke.vue'
import { FIRE_AT } from '../sim/engine'
import type { LineState } from '../sim/types'

const props = defineProps<{ line: LineState, capacity: number, color: string }>()

const load = computed(() => Math.round(Math.abs(props.line.flow)))
const over = computed(() => Math.abs(props.line.flow) > props.capacity * 1.000001)
// Steps rather than a running value: each change restarts work inside the effects
const smoke = computed(() => props.line.burnt ? 0.6 : props.line.heat > 1.6 ? 1 : props.line.heat > 1 ? 0.6 : 0)
const fire = computed(() => props.line.burnt ? 0.35 : props.line.damage > 0.7 ? 1 : props.line.damage > FIRE_AT ? 0.65 : 0)
</script>

<template>
  <InkSmoke :drift="smoke" color="#d4d4d8" :spread="60">
    <FireEmbers :smoulder="fire" :spread="34">
      <span class="meter block w-21 rounded-[10px] px-2 pt-[3px] pb-[5px] text-center" :data-tone="line.burnt ? 'bad' : over ? 'warn' : undefined">
        <span class="flex items-center justify-center gap-1 text-[11px] leading-4 whitespace-nowrap tabular-nums">
          <UIcon v-if="over || line.burnt" name="i-lucide-triangle-alert" class="size-3 shrink-0" />
          <template v-if="line.burnt">Burnt</template>
          <span v-else class="text-muted"><b class="font-medium text-highlighted">{{ load }}</b> / {{ capacity }} A</span>
        </span>
        <span class="track mt-0.5 block h-[3px]" aria-hidden="true">
          <span :style="{ '--c': over ? 'var(--ui-warning)' : color, 'width': `${Math.min(1, Math.abs(line.flow) / capacity) * 100}%` }" />
        </span>
      </span>
    </FireEmbers>
  </InkSmoke>
</template>

<style>
.meter { background: var(--pw-box); box-shadow: var(--pw-shadow); }
.meter[data-tone="warn"] { color: var(--ui-warning); box-shadow: 0 0 0 1.5px var(--ui-warning); }
.meter[data-tone="bad"] { color: var(--ui-error); box-shadow: 0 0 0 1.5px var(--ui-error); }
</style>
