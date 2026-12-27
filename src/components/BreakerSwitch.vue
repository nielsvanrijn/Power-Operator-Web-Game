<script setup lang="ts">
import { computed } from 'vue'
import type { DeviceDef, DeviceState } from '../sim/types'

const props = defineProps<{
  def: Extract<DeviceDef, { kind: 'breaker' }>
  device: DeviceState
  load: number
}>()

const state = computed(() => props.device.tripped ? 'tripped' : props.device.closed ? 'on' : 'off')
const word = computed(() => ({ on: 'On', off: 'Off', tripped: 'Trip' })[state.value])
</script>

<template>
  <span class="breaker plate flex w-20 items-center gap-1.5 p-1.5" :class="`breaker-${state}`">
    <span class="breaker-slot relative h-13 w-6.5 shrink-0 rounded-sm" aria-hidden="true">
      <span class="breaker-lever absolute inset-x-0.5 h-5 rounded-[3px]" />
    </span>
    <span class="min-w-0 flex-1 text-left leading-none">
      <span class="sign block text-[15px] text-highlighted">{{ def.label }}</span>
      <span class="mt-1 block font-mono text-[10.5px] whitespace-nowrap text-muted">{{ def.rating }} A</span>
      <span class="breaker-word sign mt-1.5 flex items-center gap-0.5 text-[14px]">
        <UIcon v-if="state === 'tripped'" name="i-lucide-triangle-alert" class="size-3" />{{ word }}
      </span>
    </span>
    <span class="absolute inset-x-1.5 bottom-0.5 h-0.5 overflow-hidden rounded-full bg-black/40" aria-hidden="true">
      <span class="breaker-load block h-full" :style="{ width: `${Math.min(1, load / def.rating) * 100}%` }" />
    </span>
  </span>
</template>

<style>
.breaker { position: relative; }

.breaker-slot {
  background: var(--well);
  box-shadow: inset 0 2px 5px rgb(0 0 0 / 0.85), 0 1px 0 rgb(255 255 255 / 0.16);
  transition: background-color 0.15s;
}

/* Up is on, down is off, a trip leaves the lever halfway */
.breaker-lever {
  top: 2px;
  background: repeating-linear-gradient(rgb(0 0 0 / 0.35) 0 1px, transparent 1px 4px) 50% 50% / 60% 9px no-repeat, linear-gradient(#fffaf0, #e6dcc2 45%, #a89d80);
  box-shadow: 0 3px 4px rgb(0 0 0 / 0.65), inset 0 0 0 0.5px #fffdf2;
  translate: 0 28px;
  transition: translate 0.16s cubic-bezier(0.5, 0, 0.6, 1.4);
}

.breaker-on .breaker-lever { translate: 0 0; }
.breaker-tripped .breaker-lever { translate: 0 14px; }
.breaker-on .breaker-slot { background: linear-gradient(transparent 50%, var(--live)), var(--well); }
.breaker-tripped .breaker-slot { background: repeating-linear-gradient(135deg, var(--alarm) 0 4px, var(--well) 4px 8px); }
.breaker-word { color: var(--engraved); }
.breaker-on .breaker-word { color: var(--live); }
.breaker-tripped .breaker-word { color: var(--alarm); }
.breaker-load { background: var(--live); }
</style>
