<script setup lang="ts">
import { computed } from 'vue'
import { useGame } from '../composables/useGame'

const { alarms } = useGame()

const TONES: Record<string, string> = { trip: 'bad', arc: 'bad', fuse: 'bad', overload: 'warn', large: 'warn', water: 'water', battery: 'warn', waiting: 'warn', ice: 'water', coolant: 'warn', hz: 'warn' }
const lit = computed(() => alarms.value.filter(a => a.lit))
</script>

<template>
  <ul class="flex flex-wrap items-center gap-1.5" aria-label="Faults">
    <li v-if="!lit.length" class="pill" data-tone="good"><UIcon name="i-lucide-check" class="size-3" />No faults</li>
    <li v-for="a in lit" :key="a.id" class="pill pill-in" :data-tone="TONES[a.id]">
      <UIcon :name="a.icon" class="size-3 shrink-0" />{{ a.label }}<span v-if="a.detail" class="tabular-nums opacity-80">{{ a.detail }}</span>
    </li>
  </ul>
</template>

<style>
.pill-in { animation: pill-in 300ms var(--pw-ease) backwards; }
@keyframes pill-in { from { opacity: 0; transform: translateY(3px); } }
</style>
