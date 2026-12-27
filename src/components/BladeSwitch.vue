<script setup lang="ts">
defineProps<{ label: string, closed: boolean, vertical: boolean, live: boolean }>()
</script>

<template>
  <!-- Beside a vertical cable the words go left and right of the blade -->
  <span
    class="plate sign text-[14px] leading-none"
    :class="[{ 'blade-live': live && closed }, vertical ? 'grid h-13 w-28 grid-cols-[1fr_1.625rem_1fr] items-center px-1.5' : 'grid w-17 grid-cols-[1fr_auto] items-baseline px-1.5 pt-1 pb-1.5']"
  >
    <span class="text-left text-highlighted" :class="{ 'order-1': !vertical }">{{ label }}</span>
    <svg v-if="vertical" viewBox="0 0 26 52" class="h-13 w-6.5 overflow-visible" aria-hidden="true">
      <g transform="rotate(90) translate(-2 -26)">
        <path d="M2 13H13M43 13H54" class="blade-line" />
        <circle cx="13" cy="13" r="3.5" class="blade-contact" />
        <circle cx="43" cy="13" r="3.5" class="blade-contact" />
        <path d="M13 13H43" class="blade blade-edge" :class="{ 'blade-open': !closed }" />
        <path d="M13 13H43" class="blade" :class="{ 'blade-open': !closed }" />
      </g>
    </svg>
    <svg v-else viewBox="0 0 56 26" class="col-span-2 h-6.5 w-14 overflow-visible" aria-hidden="true">
      <path d="M0 13H13M43 13H56" class="blade-line" />
      <circle cx="13" cy="13" r="3.5" class="blade-contact" />
      <circle cx="43" cy="13" r="3.5" class="blade-contact" />
      <path d="M13 13H43" class="blade blade-edge" :class="{ 'blade-open': !closed }" />
        <path d="M13 13H43" class="blade" :class="{ 'blade-open': !closed }" />
    </svg>
    <span class="text-right" :class="[closed ? 'blade-word' : 'text-muted', { 'order-2': !vertical }]">{{ closed ? 'Closed' : 'Open' }}</span>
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
  stroke-width: 5;
  stroke-linecap: round;
  transform-origin: 13px 13px;
  transition: rotate 0.18s cubic-bezier(0.4, 0, 0.5, 1.4);
}

.blade-open { rotate: -21deg; }

.blade-contact {
  fill: var(--well);
  stroke: #d3ad6c;
  stroke-width: 2.4;
}

.blade-live .blade, .blade-live .blade-line { stroke: var(--live); }
.blade.blade-edge { stroke: rgb(0 0 0 / 0.55); stroke-width: 8; }
.blade-live .blade-word { color: var(--live); }
.blade-word { color: var(--cream); }
</style>
