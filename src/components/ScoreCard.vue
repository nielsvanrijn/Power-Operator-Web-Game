<script setup lang="ts">
import { computed } from 'vue'
import { points, timeOfDay } from '../composables/clock'
import { useGame } from '../composables/useGame'
import { minuteOf } from '../sim/clock'
import { BONUS, mostPoints, scoreOf, TRIP_COST } from '../sim/score'

const { level, state, bestBefore } = useGame()
const score = scoreOf(level, state.value)
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
const lines = computed(() => [
  { text: 'Power delivered', points: score.delivered },
  { text: many(score.jobs, 'job finished', 'jobs finished'), points: score.jobs * BONUS },
  { text: many(score.repairs, 'box repaired', 'boxes repaired'), points: score.repairs * BONUS },
  { text: many(score.trips, 'trip', 'trips'), points: -score.trips * TRIP_COST },
])
const verdict = bestBefore.value === undefined ? 'First score for this night' : score.total > bestBefore.value ? `Your best for this night, ${points(score.total - bestBefore.value)} more than before` : `Your best for this night is ${points(bestBefore.value)}`
</script>

<template>
  <section class="well mt-4 px-4 py-3" aria-labelledby="score-title">
    <h2 id="score-title" class="panel-title">Score, night {{ level.night!.number }}<template v-if="state.status === 'lost'">, until {{ timeOfDay(minuteOf(level, state)) }}</template></h2>
    <p class="mt-0.5 flex flex-wrap items-baseline gap-x-2 tabular-nums">
      <b class="text-2xl leading-8 font-medium tracking-[-0.02em] text-highlighted">{{ points(score.total) }}</b>
      <span class="text-xs text-muted">of {{ points(mostPoints(level)) }} at most</span>
    </p>
    <p class="text-[13px]/5" :class="bestBefore !== undefined && score.total > bestBefore ? 'text-success' : 'text-muted'">{{ verdict }}</p>
    <ul class="mt-2 border-t border-white/8 pt-2 text-[13px]/5.5">
      <li v-for="l in lines" :key="l.text" class="flex justify-between gap-4"><span>{{ l.text }}</span><span class="tabular-nums text-highlighted">{{ l.points < 0 ? '−' : '' }}{{ points(Math.abs(l.points)) }}</span></li>
    </ul>
  </section>
</template>
