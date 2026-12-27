<script setup lang="ts">
import { computed } from 'vue'
import type { DeviceState } from '../sim/types'

const props = defineProps<{ label: string, device: DeviceState, load: number, oversized: boolean }>()

const state = computed(() => props.device.rating === null ? 'empty' : props.device.blown ? 'blown' : 'intact')
</script>

<template>
  <span class="plate flex w-19 flex-col items-stretch gap-1 px-1.5 pt-1 pb-1.5" :class="`fuse-${state}`">
    <span class="flex items-baseline justify-between leading-none">
      <span class="sign text-[15px] text-highlighted">{{ label }}</span>
      <span class="sign text-[13px]" :class="state === 'blown' || oversized ? 'text-error' : 'text-muted'">
        {{ state === 'empty' ? 'Empty' : state === 'blown' ? 'Blown' : oversized ? 'Too large' : 'Fitted' }}
      </span>
    </span>
    <span class="fuse-clips flex h-7 items-center rounded-sm px-0.5" aria-hidden="true">
      <span v-if="state !== 'empty'" class="fuse-body flex h-5.5 w-full items-center justify-center font-mono text-[12px] font-bold">
        <UIcon v-if="state === 'blown'" name="i-lucide-x" class="size-4" />
        <template v-else>{{ device.rating }}</template>
      </span>
    </span>
    <span class="h-0.5 overflow-hidden rounded-full bg-black/40" aria-hidden="true">
      <span class="block h-full bg-primary" :style="{ width: `${device.rating && !device.blown ? Math.min(1, load / device.rating) * 100 : 0}%` }" />
    </span>
  </span>
</template>

<style>
.fuse-clips {
  background: var(--well);
  box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.6);
}

.fuse-empty .fuse-clips {
  background: linear-gradient(90deg, #b08d57 0 7px, transparent 7px calc(100% - 7px), #b08d57 calc(100% - 7px)) 0 50% / 100% 12px no-repeat, var(--well);
}

.fuse-body {
  border-radius: 3px;
  color: #26231a;
  background: linear-gradient(rgb(255 255 255 / 0.45), transparent 45%, rgb(0 0 0 / 0.22)), linear-gradient(90deg, #c49a5a 0 9px, #efe7d2 9px calc(100% - 9px), #c49a5a calc(100% - 9px));
}

.fuse-blown .fuse-body {
  color: var(--alarm);
  background: linear-gradient(rgb(255 255 255 / 0.15), transparent 45%), linear-gradient(90deg, #7a6038 0 9px, #2a2620 9px calc(100% - 9px), #7a6038 calc(100% - 9px));
}
</style>
