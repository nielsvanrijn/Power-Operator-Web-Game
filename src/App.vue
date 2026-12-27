<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import LevelScreen from './components/LevelScreen.vue'
import StartScreen from './components/StartScreen.vue'
import { levelById, LEVELS } from './levels'

const route = ref(location.hash.slice(2))
const level = computed(() => levelById(route.value))
const next = computed(() => level.value && LEVELS[LEVELS.indexOf(level.value) + 1])

const go = (id = '') => (location.hash = `/${id}`)
const onHash = () => (route.value = location.hash.slice(2))

onMounted(() => window.addEventListener('hashchange', onHash))
onBeforeUnmount(() => window.removeEventListener('hashchange', onHash))
</script>

<template>
  <UApp>
    <LevelScreen v-if="level" :key="level.id" :level="level" :has-next="!!next" @leave="go()" @next="go(next?.id)" />
    <StartScreen v-else @play="go" />
  </UApp>
</template>
