<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { unlockSound } from './audio/player'
import LevelScreen from './components/LevelScreen.vue'
import StartScreen from './components/StartScreen.vue'
import { progress } from './composables/progress'
import { levelById, LEVELS } from './levels'

const route = ref(location.hash.slice(2))
const level = computed(() => levelById(route.value))
const next = computed(() => level.value && LEVELS[LEVELS.indexOf(level.value) + 1])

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
    <LevelScreen v-if="level" :key="level.id" :level="level" :next="next" @leave="go()" @next="go(next?.id)" @open="go" />
    <StartScreen v-else @play="go" />
  </UApp>
</template>
