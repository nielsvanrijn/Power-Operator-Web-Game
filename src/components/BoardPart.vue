<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useGame, useGameEvent } from '../composables/useGame'
import { leaves } from '../composables/geometry'
import ElectricSparks from '../effects/electric-sparks/ElectricSparks.vue'
import type { SparksPreset } from '../effects/electric-sparks/useSparks'
import WaterSplash from '../effects/water-splash/WaterSplash.vue'
import { lineRatio, oversized } from '../sim/engine'
import type { LayoutName, LineDef, NodeDef } from '../sim/types'
import DeviceChip from './DeviceChip.vue'
import NodeCard from './NodeCard.vue'

const props = defineProps<{ node?: NodeDef, line?: LineDef, layout: LayoutName, color: string, delay?: number }>()
const emit = defineEmits<{ inspect: [] }>()

const { level, state, phase, selected, act, select } = useGame()
const sparks = useTemplateRef<InstanceType<typeof ElectricSparks>>('sparks')
const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')

const id = computed(() => (props.node ?? props.line)!.id)
const kind = computed(() => props.node ? 'node' as const : 'line' as const)
const device = computed(() => props.line && state.value.devices[props.line.id])
const flow = computed(() => props.line ? Math.abs(state.value.lines[props.line.id]!.flow) : 0)
const isSelected = computed(() => selected.value?.kind === kind.value && selected.value.id === id.value)

const label = computed(() => {
  const s = state.value
  if (props.line) {
    const def = props.line.device!
    const d = device.value!
    if (def.kind === 'switch') return `Switch ${def.label}, ${d.closed ? 'closed' : 'open'}`
    if (def.kind === 'breaker') return `Breaker ${def.label}, ${d.tripped ? 'tripped' : d.closed ? 'on' : 'off'}, ${Math.round(flow.value)} of ${def.rating} amps`
    return `Fuse holder ${def.label}, ${d.rating === null ? 'empty' : d.blown ? 'blown' : `${d.rating} amp fuse`}, cable takes ${props.line.capacity} amps. Choose a fuse`
  }
  const n = props.node!
  switch (n.kind) {
    case 'source': return `${n.label}, source, ${s.sources[n.id]!.tripped ? 'tripped' : `${Math.round(s.sources[n.id]!.output)} of ${n.capacity} amps`}`
    case 'selector': return `Junction ${n.label}, set to ${n.portLabels[s.selectors[n.id]!]}. Press to turn`
    case 'load': return `${n.label}, needs ${n.demand} amps, ${s.loads[n.id]!.supplied ? 'has power' : 'no power'}`
    case 'box': {
      const b = s.boxes[n.id]!
      return `${n.label}, ${b.live ? 'live' : b.isolated ? 'isolated' : 'dead'}${b.inspected ? b.leaking ? ', leaking' : ', sound' : ''}. Open for inspection and repair`
    }
    case 'earth': return `${n.label}, earthed work site, keep it dead`
    default: return `Busbar ${n.label}`
  }
})

const spark = (preset: SparksPreset, intensity: number, color?: string, at?: { x: number, y: number }) => sparks.value?.trigger(at, { preset, intensity, color })
const later = new Set<ReturnType<typeof setTimeout>>()
function after(seconds: number, run: () => void) {
  const id = setTimeout(() => {
    later.delete(id)
    run()
  }, seconds * 1000)
  later.add(id)
}

function press(e: MouseEvent) {
  select({ kind: kind.value, id: id.value })
  const def = props.line?.device
  if (def && def.kind !== 'fuse') {
    const carried = flow.value > 0
    act({ type: 'toggle', line: props.line!.id })
    const d = device.value!
    if (d.closed && flow.value > 0) {
      spark(def.kind === 'breaker' ? 'burst' : 'zap', 1.1)
      if (def.kind === 'switch') spark('tick', 0.9)
    }
    else if (!d.closed && !d.tripped) {
      // Contacts that part under load draw an arc
      if (carried) spark('zap', 1.2)
      spark('fizzle', carried ? 0.9 : 0.5)
    }
  }
  else if (props.node?.kind === 'selector') {
    const n = props.node
    act({ type: 'select', node: n.id, position: (state.value.selectors[n.id]! + 1) % n.ports.length })
  }
  // Enter and Space arrive as a click without a pointer
  else if (e.detail === 0 && (def || props.node?.kind === 'box')) emit('inspect')
}

useGameEvent((e) => {
  const mine = ('line' in e && e.line === props.line?.id) || ('node' in e && e.node === props.node?.id)
  if (!mine) return
  // Power arriving runs round the edge of the card in the feeder's colour, which is known after the render
  if (e.type === 'supplied') nextTick(() => after(props.delay ?? 0, () => spark('trace', 1.2, props.color)))
  if (e.type === 'lost-supply') sparks.value?.trigger(undefined, { preset: 'fizzle', intensity: 0.6 })
  if (e.type === 'source-trip') sparks.value?.trigger(undefined, { preset: 'jolt', color: 'var(--ui-error)', intensity: 1.4 })
  if (e.type === 'trip' || e.type === 'blow') {
    sparks.value?.trigger(undefined, { preset: 'jolt', color: 'var(--ui-error)', intensity: e.cause === 'short' ? 1.4 : 0.9 })
    if (e.cause === 'short') sparks.value?.trigger(undefined, { preset: 'burst', color: 'var(--ui-error)', intensity: 1.2 })
  }
  // An unopened box keeps its secret; the breaker shows the arc instead
  if (e.type === 'short' && (props.node?.kind === 'earth' || state.value.boxes[props.node!.id]?.inspected))
    sparks.value?.trigger(undefined, { preset: 'trace', color: 'var(--ui-error)', intensity: 1.4 })
  if (e.type === 'repaired') sparks.value?.trigger(undefined, { preset: 'trace', intensity: 0.7 })
})

function terminal() {
  const r = sparks.value!.$el.getBoundingClientRect()
  return { x: Math.random() < 0.5 ? r.left : r.right, y: r.top + r.height / 2 }
}

// A live junction draws an arc from the contact it leaves, and sparks on the one it reaches
watch(() => props.node?.kind === 'selector' ? state.value.selectors[props.node.id]! : undefined, (at, was) => {
  const n = props.node
  if (at === undefined || was === undefined || n?.kind !== 'selector') return
  if (![n.common, n.ports[at]!, n.ports[was]!].some(id => state.value.lines[id]!.hot.some(Boolean))) return
  const contact = (port: number) => {
    const r = sparks.value!.$el.getBoundingClientRect()
    const [x, y] = leaves(level, level.lines.find(l => l.id === n.ports[port])!, n.id, props.layout)
    return { x: r.left + r.width / 2 * (1 + x), y: r.top + r.height / 2 * (1 + y) }
  }
  spark('tick', 1, props.color, contact(was))
  after(0.2, () => {
    spark('tick', 1.3, props.color, contact(at))
    spark('zap', 1, props.color, contact(at))
  })
})

// A fuse clicks into its holder, with more noise on a live cable
watch(() => props.line?.device?.kind === 'fuse' ? device.value!.rating : undefined, (rating, was) => {
  if (rating) spark(state.value.lines[props.line!.id]!.live ? 'burst' : 'tick', 0.8, props.color, terminal())
  else if (was && state.value.tick) spark('fizzle', 0.5)
})

// The intake hums while it delivers
const humming = computed(() => phase.value === 'running' && props.node?.kind === 'source' && state.value.sources[props.node.id]!.output > 0)
let hum: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(humming, (on) => {
  clearInterval(hum)
  if (on) hum = setInterval(() => spark('zap', 0.6, props.color), 3700)
}, { immediate: true }))

// A device above its limit crackles until something gives
const strained = computed(() => !!device.value && phase.value === 'running' && lineRatio(level, state.value, props.line!.id) > 1.000001)
let crackle: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(strained, (on) => {
  clearInterval(crackle)
  if (!on) return
  // From one of the terminals, so the label stays readable
  const spit = () => sparks.value?.trigger(terminal(), { preset: 'tick', color: 'var(--ui-warning)', intensity: 0.8 })
  spit()
  crackle = setInterval(spit, 800)
}, { immediate: true }))

// A leaking box drips now and then
const leaking = computed(() => !!props.node && !!state.value.boxes[props.node.id]?.leaking)
let drip: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(leaking, (on) => {
  clearInterval(drip)
  if (on) drip = setInterval(() => water.value?.trigger(undefined, { preset: 'drip', intensity: 0.7 }), 4800)
}, { immediate: true }))
onBeforeUnmount(() => {
  clearInterval(drip)
  clearInterval(crackle)
  clearInterval(hum)
  later.forEach(clearTimeout)
})
</script>

<template>
  <ElectricSparks ref="sparks" :target="'.part'">
    <component :is="node?.kind === 'box' ? WaterSplash : 'span'" :ref="node?.kind === 'box' ? 'water' : undefined" class="inline-flex" v-bind="node?.kind === 'box' ? { target: '.part', color: 'var(--ui-info)' } : {}">
      <button
        type="button"
        class="part block cursor-pointer select-none"
        :class="node?.kind === 'selector' || node?.kind === 'bus' || line?.device?.kind === 'switch' ? 'rounded-full' : 'rounded-xl'"
        :data-part="id"
        :data-selected="isSelected"
        :aria-label="label"
        :aria-pressed="line && line.device!.kind !== 'fuse' ? device!.closed : undefined"
        @click="press"
      >
        <DeviceChip v-if="line" :def="line.device!" :device="device!" :load="flow" :live="state.lines[line.id]!.live" :oversized="oversized(level, state, line.id)" :color="color" />
        <NodeCard v-else :node="node!" :layout="layout" :color="color" />
      </button>
    </component>
  </ElectricSparks>
</template>

<style>
.part-card {
  border-radius: 12px;
  background: var(--pw-box);
  box-shadow: var(--pw-shadow);
  transition: box-shadow 200ms ease, background-color 200ms ease;
}
.part-card.rounded-full { border-radius: 999px; }
.part:hover .part-card { background: color-mix(in srgb, #fff 11%, var(--pw-card)); box-shadow: var(--pw-raise); }
.part-card[data-tone="bad"] { box-shadow: 0 0 0 1px var(--ui-error); }
.part-card[data-tone="warn"] { box-shadow: 0 0 0 1px var(--ui-warning); }
.part-card[data-tone="water"] { box-shadow: 0 0 0 1px var(--ui-info); }

.part[data-selected="true"] { outline: 1.5px solid rgb(255 255 255 / 0.55); outline-offset: 3px; }
.part:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 3px; }
</style>
