<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { unlockSound } from './audio/player'
import LevelScreen from './components/LevelScreen.vue'
import StartScreen from './components/StartScreen.vue'
import { progress } from './composables/progress'
import { levelById, LEVELS, pathOf } from './levels'
import { LAST_NIGHT, NIGHT_ID, nightShift } from './levels/night-shift'

const route = ref(location.hash.slice(2))
const level = computed(() => levelById(route.value === NIGHT_ID ? `${NIGHT_ID}/${progress.nights.night}` : route.value))
const next = computed(() => {
  const night = level.value?.night?.number
  if (night) return night < LAST_NIGHT ? nightShift(night + 1) : undefined
  const after = level.value && LEVELS[LEVELS.indexOf(level.value) + 1]
  return after?.night ? nightShift(progress.nights.night) : after
})
watch(level, l => l?.night && (progress.nights.night = l.night.number), { immediate: true })

const go = (id = '') => (location.hash = `/${id}`)
const onHash = () => (route.value = location.hash.slice(2))

const PRESSES = ['pointerup', 'click', 'keydown'] as const

function onKey(e: KeyboardEvent) {
  if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) progress.sound = !progress.sound
}

onMounted(() => {
  window.addEventListener('hashchange', onHash)
  window.addEventListener('keydown', onKey)
  PRESSES.forEach(p => window.addEventListener(p, unlockSound, true))
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', onHash)
  window.removeEventListener('keydown', onKey)
  PRESSES.forEach(p => window.removeEventListener(p, unlockSound, true))
})
</script>

<template>
  <UApp>
    <LevelScreen v-if="level" :key="pathOf(level)" :level="level" :next="next" @leave="go()" @next="next && go(pathOf(next))" @open="go" />
    <StartScreen v-else @play="go" />
  </UApp>
</template>
