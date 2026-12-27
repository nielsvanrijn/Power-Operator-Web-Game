<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useGame, useGameEvent } from '../composables/useGame'
import ElectricSparks from '../effects/electric-sparks/ElectricSparks.vue'
import WaterSplash from '../effects/water-splash/WaterSplash.vue'
import { oversized } from '../sim/engine'
import type { LayoutName, LineDef, NodeDef } from '../sim/types'
import BladeSwitch from './BladeSwitch.vue'
import BreakerSwitch from './BreakerSwitch.vue'
import FuseHolder from './FuseHolder.vue'
import NodePlate from './NodePlate.vue'

const props = defineProps<{ node?: NodeDef, line?: LineDef, layout: LayoutName, vertical?: boolean }>()
const emit = defineEmits<{ inspect: [] }>()

const { level, state, selected, act, select } = useGame()
const sparks = useTemplateRef<InstanceType<typeof ElectricSparks>>('sparks')
const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')

const id = computed(() => (props.node ?? props.line)!.id)
const kind = computed(() => props.node ? 'node' as const : 'line' as const)
const device = computed(() => props.line && state.value.devices[props.line.id])
const breaker = computed(() => props.line?.device?.kind === 'breaker' ? props.line.device : undefined)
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

function press(e: MouseEvent) {
  select({ kind: kind.value, id: id.value })
  const def = props.line?.device
  if (def && def.kind !== 'fuse') {
    act({ type: 'toggle', line: props.line!.id })
    const d = device.value!
    if (d.closed && flow.value > 0) sparks.value?.trigger(undefined, { preset: def.kind === 'breaker' ? 'burst' : 'tick', intensity: 0.9 })
    else if (!d.closed && !d.tripped) sparks.value?.trigger(undefined, { preset: 'fizzle', intensity: 0.5 })
  }
  else if (props.node?.kind === 'selector') {
    const n = props.node
    const live = state.value.lines[n.common]!.live
    act({ type: 'select', node: n.id, position: (state.value.selectors[n.id]! + 1) % n.ports.length })
    if (live || state.value.lines[n.common]!.live) sparks.value?.trigger(undefined, { preset: 'zap', intensity: 0.8 })
  }
  // Enter and Space arrive as a click without a pointer
  else if (e.detail === 0 && (def || props.node?.kind === 'box')) emit('inspect')
}

useGameEvent((e) => {
  const mine = ('line' in e && e.line === props.line?.id) || ('node' in e && e.node === props.node?.id)
  if (!mine) return
  if (e.type === 'trip' || e.type === 'blow') {
    sparks.value?.trigger(undefined, { preset: 'jolt', color: 'var(--ui-error)', intensity: e.cause === 'short' ? 1.4 : 0.9 })
    if (e.cause === 'short') sparks.value?.trigger(undefined, { preset: 'burst', color: 'var(--ui-error)', intensity: 1.2 })
  }
  // An unopened box keeps its secret; the breaker shows the arc instead
  if (e.type === 'short' && (props.node?.kind === 'earth' || state.value.boxes[props.node!.id]?.inspected))
    sparks.value?.trigger(undefined, { preset: 'trace', color: 'var(--ui-error)', intensity: 1.4 })
  if (e.type === 'repaired') sparks.value?.trigger(undefined, { preset: 'trace', intensity: 0.7 })
})

// A leaking box drips now and then
const leaking = computed(() => !!props.node && !!state.value.boxes[props.node.id]?.leaking)
let drip: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(leaking, (on) => {
  clearInterval(drip)
  if (on) drip = setInterval(() => water.value?.trigger(undefined, { preset: 'drip', intensity: 0.7 }), 4800)
}, { immediate: true }))
onBeforeUnmount(() => clearInterval(drip))
</script>

<template>
  <ElectricSparks ref="sparks" :target="'.part'">
    <component :is="node?.kind === 'box' ? WaterSplash : 'span'" :ref="node?.kind === 'box' ? 'water' : undefined" class="inline-flex" v-bind="node?.kind === 'box' ? { target: '.part', color: 'var(--ui-info)' } : {}">
      <button
        type="button"
        class="part block rounded-md select-none"
        :class="{ 'rounded-full': node?.kind === 'selector' }"
        :data-part="id"
        :data-selected="isSelected"
        :aria-label="label"
        :aria-pressed="line && line.device!.kind !== 'fuse' ? device!.closed : undefined"
        @click="press"
      >
        <template v-if="line">
          <BreakerSwitch v-if="breaker" :def="breaker" :device="device!" :load="flow" />
          <BladeSwitch v-else-if="line.device!.kind === 'switch'" :label="line.device!.label" :closed="device!.closed" :vertical="!!vertical" :live="state.lines[line.id]!.live" />
          <FuseHolder v-else :label="line.device!.label" :device="device!" :load="flow" :oversized="oversized(level, state, line.id)" />
        </template>
        <NodePlate v-else :node="node!" :layout="layout" />
      </button>
    </component>
  </ElectricSparks>
</template>
