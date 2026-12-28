<script setup lang="ts">
import { computed } from 'vue'
import { balanceOf, hzLabel } from '../composables/frequency'
import { useGame } from '../composables/useGame'
import { timeOf } from '../sim/clock'
import { BAND, COLLAPSE, inBand, NORMAL_HZ } from '../sim/frequency'

const props = defineProps<{ width: number, x: (seconds: number) => number }>()
const { level, state, hzTrack, hzAhead } = useGame()

const HEIGHT = 50
const y = (hz: number) => HEIGHT / 2 - (hz - NORMAL_HZ) / COLLAPSE * (HEIGHT / 2 - 3)
const [top, bottom] = [y(NORMAL_HZ + BAND), y(NORMAL_HZ - BAND)]
type Track = [seconds: number, hz: number][]
const pathOf = (track: Track) => track.map(([s, hz], i) => `${i ? 'L' : 'M'}${props.x(s).toFixed(1)} ${y(hz).toFixed(1)}`).join('')

const here = computed<Track[number]>(() => [timeOf(state.value), state.value.hz])
const behind = computed(() => pathOf([...hzTrack.value, here.value]))
const ahead = computed(() => pathOf([here.value, ...hzAhead.value.filter(([s]) => s > here.value[0])]))
/** Where everything would shut down */
const end = computed(() => {
  const last = hzAhead.value.at(-1)
  return last && Math.abs(last[1] - NORMAL_HZ) >= COLLAPSE ? last : undefined
})
const balance = computed(() => balanceOf(level, state.value))
</script>

<template>
  <div class="timeline mb-1 grid" data-guide="frequency">
    <div class="flex flex-col justify-center pr-3 text-xs whitespace-nowrap tabular-nums" :style="{ height: `${HEIGHT}px` }">
      <span class="flex items-center gap-2"><UIcon name="i-lucide-activity" class="size-3.5 shrink-0 text-highlighted" /><span class="font-medium text-highlighted">Frequency</span></span>
      <span class="mt-0.5 pl-[22px]" :class="inBand(state.hz) ? 'text-muted' : 'font-medium text-warning'">{{ hzLabel(state.hz) }}<template v-if="balance.way !== 'level'">, {{ balance.way === 'up' ? 'rising' : 'falling' }}</template></span>
    </div>
    <div class="relative min-w-0" :style="{ height: `${HEIGHT}px` }" aria-hidden="true">
      <svg v-if="width" :width="width" :height="HEIGHT" class="absolute inset-0 block overflow-visible">
        <rect :width="width" :height="HEIGHT" rx="6" class="hz-out" />
        <rect :y="top" :width="width" :height="bottom - top" class="hz-band" />
        <path :d="`M0 ${top}H${width}M0 ${bottom}H${width}`" class="timeline-limit" />
        <path :d="ahead" class="hz-line hz-ahead" />
        <path :d="behind" class="hz-line" />
        <text x="5" :y="top - 2.5" class="plan-amps">51 Hz</text>
        <text x="5" :y="bottom + 9.5" class="plan-amps">49 Hz</text>
        <path v-if="end" :d="`M${x(end[0]) - 3.5} ${y(end[1]) - 3.5}l7 7m0-7l-7 7`" class="timeline-mark" />
        <circle :cx="x(here[0])" :cy="y(here[1])" r="3.5" class="hz-dot" />
      </svg>
      <span class="plan-now pointer-events-none absolute inset-y-0" :style="{ left: `${x(here[0]) - 0.75}px`, opacity: 0.35 }" />
    </div>
  </div>
</template>

<style>
.hz-out { fill: color-mix(in srgb, var(--ui-warning) 9%, transparent); }
.hz-band { fill: var(--pw-card); }
.hz-line { fill: none; stroke: var(--pw-lime); stroke-width: 1.75; stroke-linejoin: round; }
.hz-ahead { stroke-dasharray: 3 3; stroke-opacity: 0.8; stroke-width: 1.5; }
.hz-dot { fill: var(--pw-lime); stroke: var(--pw-card); stroke-width: 1.5; }
</style>
