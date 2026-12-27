<script setup lang="ts">
import { computed } from 'vue'
import { useGame } from '../composables/useGame'
import { inOrder } from '../sim/engine'

const { level, state, alarms, powered } = useGame()

const steady = computed(() => inOrder(level, state.value))
const left = computed(() => Math.max(0, level.hold - state.value.stable))
</script>

<template>
  <div class="flex flex-wrap gap-1.5" aria-label="Alarm windows" role="group">
    <div class="window relative overflow-hidden" :class="{ 'window-good': steady }">
      <span v-if="steady" class="absolute inset-y-0 left-0 bg-primary/30" :style="{ width: `${Math.min(1, state.stable / level.hold) * 100}%` }" aria-hidden="true" />
      <UIcon :name="steady ? 'i-lucide-timer' : powered ? 'i-lucide-zap' : 'i-lucide-power-off'" class="relative size-4 shrink-0" />
      <span class="relative min-w-0">
        <span class="sign block text-[15px] leading-tight">{{ steady ? 'Stable' : powered ? 'On load' : 'Board dead' }}</span>
        <span class="window-detail">{{ steady ? `Hold ${left.toFixed(1)} s` : powered ? 'Work to do' : 'Safe to plan' }}</span>
      </span>
    </div>
    <div v-for="a in alarms" :key="a.id" class="window" :class="{ 'window-lit': a.lit }">
      <UIcon :name="a.icon" class="size-4 shrink-0" />
      <span class="min-w-0">
        <span class="sign block text-[15px] leading-tight">{{ a.label }}</span>
        <span class="window-detail">{{ a.lit ? a.detail : 'Clear' }}</span>
      </span>
    </div>
  </div>
</template>

<style>
.window {
  display: flex;
  flex: 1 1 6.8rem;
  min-width: 0;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 4px;
  color: #8fa097;
  background: linear-gradient(#0d1412, #1b2623);
  box-shadow: inset 0 0 0 1px #5f4f33, inset 0 3px 6px rgb(0 0 0 / 0.6), 0 1px 0 rgb(255 255 255 / 0.07);
}

.window-detail {
  display: block;
  overflow: hidden;
  font-size: 11.5px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Four windows make two rows of two on a phone */
@media (max-width: 640px) {
  .window:first-child:nth-last-child(4), .window:first-child:nth-last-child(4) ~ .window { flex-basis: 40%; }
}

/* A lit window is a bright tile with dark text: shape and contrast, not only colour */
.window-lit {
  color: #2a0f07;
  background: linear-gradient(rgb(255 255 255 / 0.25), transparent 60%), var(--alarm);
  box-shadow: inset 0 0 0 2px #ffc2af;
}

.window-good {
  color: var(--cream);
  box-shadow: inset 0 0 0 1px var(--live);
}
</style>
