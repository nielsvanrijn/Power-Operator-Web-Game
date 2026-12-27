<script setup lang="ts">
import { computed } from 'vue'
import type { Severity } from '../composables/messages'
import { useGame } from '../composables/useGame'
import { clock } from '../composables/clock'

const { log } = useGame()

const ICONS: Record<Severity, string> = {
  alarm: 'i-lucide-octagon-alert',
  warning: 'i-lucide-triangle-alert',
  good: 'i-lucide-check',
  note: 'i-lucide-info',
}
const latest = computed(() => log.value.find(e => e.severity === 'alarm' || e.severity === 'warning')?.text)
</script>

<template>
  <section class="panel flex min-h-0 flex-col p-4" aria-labelledby="log-title">
    <h2 id="log-title" class="sign text-lg leading-none text-highlighted">Desk log</h2>
    <p v-if="!log.length" class="mt-2 text-sm/5 text-muted">Quiet so far.</p>
    <ol v-else class="-mr-2 mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-2 max-[1079px]:max-h-48" tabindex="0" aria-label="Events, newest first">
      <li v-for="e in log" :key="e.id" class="flex items-start gap-2 text-[13px]/5">
        <span class="text-[12px]/5 tabular-nums text-dimmed">{{ clock(e.time) }}</span>
        <UIcon :name="ICONS[e.severity]" class="mt-0.75 size-3.5 shrink-0" :class="{ 'text-error': e.severity === 'alarm', 'text-warning': e.severity === 'warning', 'text-primary': e.severity === 'good' }" />
        <span>{{ e.text }}</span>
      </li>
    </ol>
    <span class="sr-only" aria-live="assertive">{{ latest }}</span>
  </section>
</template>
