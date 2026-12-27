<script setup lang="ts">
defineProps<{ label: string, closed: boolean, vertical: boolean, live: boolean }>()
</script>

<template>
  <span class="plate flex w-17 flex-col items-center px-1.5 pt-1 pb-1.5" :class="{ 'blade-live': live && closed }">
    <svg viewBox="0 0 56 26" class="h-6.5 w-14" aria-hidden="true">
      <g :transform="vertical ? 'rotate(90 28 13) translate(8.5 0) scale(0.7 1)' : undefined">
        <path d="M0 13H13M43 13H56" class="blade-line" />
        <circle cx="13" cy="13" r="3.5" class="blade-contact" />
        <circle cx="43" cy="13" r="3.5" class="blade-contact" />
        <path d="M13 13H43" class="blade" :class="{ 'blade-open': !closed }" />
      </g>
    </svg>
    <span class="sign flex w-full items-baseline justify-between text-[14px] leading-none">
      <span class="text-highlighted">{{ label }}</span>
      <span :class="closed ? 'blade-word' : 'text-muted'">{{ closed ? 'Closed' : 'Open' }}</span>
    </span>
  </span>
</template>

<style>
.blade-line, .blade {
  fill: none;
  stroke: var(--engraved);
  stroke-width: 4;
}

.blade {
  stroke: var(--cream);
  stroke-linecap: round;
  transform-origin: 13px 13px;
  transition: rotate 0.18s cubic-bezier(0.4, 0, 0.5, 1.4);
}

.blade-open { rotate: -28deg; }

.blade-contact {
  fill: var(--well);
  stroke: var(--cream);
  stroke-width: 2;
}

.blade-live .blade, .blade-live .blade-line { stroke: var(--live); }
.blade-live .blade-word { color: var(--live); }
.blade-word { color: var(--cream); }
</style>
