<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { minutesLabel, timeOfDay } from '../composables/clock'
import { loadStatus } from '../composables/plan'
import { minuteOf } from '../sim/clock'
import { backAt, balanceOf, hzLabel } from '../composables/frequency'
import { partLabel } from '../composables/messages'
import { useGame, useGameEvent } from '../composables/useGame'
import { leaves } from '../composables/geometry'
import ElectricSparks from '../effects/electric-sparks/ElectricSparks.vue'
import type { SparksPreset } from '../effects/electric-sparks/useSparks'
import Frost from '../effects/frost/Frost.vue'
import WaterSplash from '../effects/water-splash/WaterSplash.vue'
import { capacityOf, COOLING, isFrozen, jacketAt } from '../sim/cooling'
import { lineRatio, oversized } from '../sim/engine'
import { loadOf } from '../sim/joints'
import type { Cooling, LayoutName, LineDef, NodeDef, StoreMode } from '../sim/types'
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
const over = computed(() => {
  const def = props.line?.device
  return def?.kind === 'timer' && minuteOf(level, state.value) >= device.value!.from! + def.minutes
})
const frost = useTemplateRef<InstanceType<typeof Frost>>('frost')
const jacket = computed(() => props.line && state.value.jackets[props.line.id])
const frozen = computed(() => isFrozen(level, state.value, id.value))
/** The jacket that can freeze this part */
const threat = jacketAt(level, id.value)?.id
const wrapper = props.node?.kind === 'box'
  ? { is: WaterSplash, ref: 'water', props: { target: '.part', color: 'var(--ui-info)' } }
  : threat || jacket.value ? { is: Frost, ref: 'frost', props: { target: '.part', hold: true, spread: 60, intensity: 0.8 } } : { is: 'span', ref: undefined, props: {} }
/** In steps, so the effect is not disturbed all the time */
const chill = computed(() => threat ? Math.round(state.value.jackets[threat]!.ice * 10) / 10 : (jacket.value?.cooling ?? 0) * 0.2)
const isSelected = computed(() => selected.value?.kind === kind.value && selected.value.id === id.value)

const label = computed(() => {
  const s = state.value
  if (props.line) {
    const def = props.line.device!
    const d = device.value!
    if (def.kind === 'cooler') return `Cooling jacket ${def.label}, ${COOLING[jacket.value!.cooling].label}, cable takes ${capacityOf(level, s, props.line.id)} amps. Press to change`
    if (def.kind === 'switch') return `Switch ${def.label}, ${d.closed ? 'closed' : 'open'}${frozen.value ? ', frozen' : ''}`
    if (def.kind === 'timer') return `Timer ${def.label}, ${over.value ? 'done, started' : d.closed ? 'closed, started' : 'open, starts'} at ${timeOfDay(d.from!)} for ${minutesLabel(def.minutes)}`
    if (def.kind === 'breaker') return `Breaker ${def.label}, ${d.tripped ? 'tripped' : d.closed ? 'on' : 'off'}, ${Math.round(flow.value)} of ${def.rating} amps`
    return `Fuse holder ${def.label}, ${d.rating === null ? 'empty' : d.blown ? 'blown' : `${d.rating} amp fuse`}, cable takes ${props.line.capacity} amps. Choose a fuse`
  }
  const n = props.node!
  switch (n.kind) {
    case 'source': return `${n.label}, source, ${s.sources[n.id]!.tripped ? 'tripped' : backAt(level, s, n) ? `out until ${backAt(level, s, n)}` : `${Math.round(s.sources[n.id]!.output)} of ${n.capacity} amps`}`
    case 'selector': return `Junction ${n.label}, set to ${n.portLabels[s.selectors[n.id]!]}. ${frozen.value ? 'Frozen' : 'Press to turn'}`
    case 'joint': {
      const j = s.joints[n.id]!
      return `Joint ${n.label}, carries ${Math.round(loadOf(level, s, n.id))} amps, ${j.replaced ? 'new clamp' : j.sound ? 'sound' : 'not tested'}. Open to replace its clamp`
    }
    case 'load': if (n.bank) return `${n.label}, draws ${n.demand} amps for a test, ${s.loads[n.id]!.on ? 'on' : 'off'}. Press to change`
      if (n.hose) return `${n.label}, ${s.loads[n.id]!.supplied ? 'has power' : 'no power'}, ${s.hose ? `hose in ${partLabel(level, s.hose)}. Press to move it` : 'hose not laid. Press to lay it'}`
      return n.jobs || n.profile ? `${n.label}, ${loadStatus(level, s, n).text}` : `${n.label}, needs ${n.demand} amps, ${s.loads[n.id]!.supplied ? 'has power' : 'no power'}`
    case 'box': {
      const b = s.boxes[n.id]!
      return `${n.label}, ${b.live ? 'live' : b.isolated ? 'isolated' : 'dead'}${b.inspected ? b.leaking ? `, leaking, ${Math.round(b.water * 100)} percent full` : ', sound' : ''}${s.hose === n.id ? ', hose laid' : ''}. Open for inspection and repair`
    }
    case 'earth': return n.during ? `${n.label}, needs a dead cable from ${timeOfDay(n.during[0])} to ${timeOfDay(n.during[1])}` : `${n.label}, earthed work site, keep it dead`
    case 'renewable': return `${n.label}, gives ${Math.round(s.feeds[n.id]!)} amps`
    case 'store': return `${n.label}, ${Math.round(s.stores[n.id]!.charge / n.capacity * 100)} percent full, ${n.fuel ? s.stores[n.id]!.mode === 'supply' ? 'running' : 'off' : `set to ${s.stores[n.id]!.mode}`}. Press to change`
    case 'flywheel': return `${n.label}, ${hzLabel(s.hz)}, ${balanceOf(level, s).text}`
    case 'chiller': return `${n.label}, ${Math.floor(s.stores[n.id]!.charge)} of ${n.capacity} litres of coolant, ${s.stores[n.id]!.mode === 'rest' ? 'resting' : 'making more'}. Press to change`
    default: return `Busbar ${n.label}`
  }
})

const NEXT_MODE: Record<StoreMode, StoreMode> = { rest: 'charge', charge: 'supply', supply: 'rest' }

const spark = (preset: SparksPreset, intensity: number, color?: string, at?: { x: number, y: number }) => sparks.value?.trigger(at, { preset, intensity, color })
const later = new Set<ReturnType<typeof setTimeout>>()
function after(seconds: number, run: () => void) {
  const id = setTimeout(() => {
    later.delete(id)
    run()
  }, seconds * 1000)
  later.add(id)
}

/** Stuck ice gives a little and stays */
function knock() {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) frost.value?.$el.animate(['0', '-2px', '1.5px', '-1px', '0'].map(translate => ({ translate })), { duration: 240 })
}

function press(e: MouseEvent) {
  select({ kind: kind.value, id: id.value })
  const def = props.line?.device
  if (frozen.value) knock()
  if (def?.kind === 'cooler') act({ type: 'cool', line: props.line!.id, cooling: (jacket.value!.cooling + 1) % 3 as Cooling })
  else if (def && def.kind !== 'fuse' && def.kind !== 'timer') {
    const carried = flow.value > 0
    if (!act({ type: 'toggle', line: props.line!.id })) return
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
  else if (props.node?.kind === 'store') {
    const { mode } = state.value.stores[props.node.id]!
    act({ type: 'mode', node: props.node.id, mode: props.node.fuel ? mode === 'supply' ? 'rest' : 'supply' : NEXT_MODE[mode] })
    if (state.value.feeds[props.node.id]) spark('zap', 0.9, 'var(--pw-lime)')
  }
  else if (props.node?.kind === 'chiller') {
    const { mode } = state.value.stores[props.node.id]!
    act({ type: 'mode', node: props.node.id, mode: mode === 'rest' ? 'charge' : 'rest' })
    if (state.value.feeds[props.node.id]) spark('zap', 0.9, 'var(--pw-ice)')
  }
  else if (props.node?.kind === 'load' && props.node.hose) {
    const boxes = level.nodes.filter(n => n.kind === 'box')
    act({ type: 'hose', node: boxes[(boxes.findIndex(b => b.id === state.value.hose) + 1) % boxes.length]!.id })
  }
  else if (props.node?.kind === 'load' && props.node.bank) {
    const load = state.value.loads[props.node.id]!
    act({ type: 'test', node: props.node.id, on: !load.on })
    if (load.supplied) spark(load.on ? 'zap' : 'fizzle', 1, props.color)
  }
  // Enter and Space arrive as a click without a pointer
  else if (e.detail === 0 && (def || props.node?.kind === 'box' || props.node?.kind === 'joint')) emit('inspect')
}

useGameEvent((e) => {
  const mine = ('line' in e && e.line === props.line?.id) || ('node' in e && e.node === props.node?.id) || ('part' in e && e.part === id.value)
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
  if (e.type === 'short' && state.value.boxes[e.node]?.inspected !== false)
    sparks.value?.trigger(undefined, { preset: 'trace', color: 'var(--ui-error)', intensity: 1.4 })
  if (e.type === 'link-out') spark('fizzle', 1.2)
  if (e.type === 'link-back') spark('burst', 1.2)
  if (e.type === 'strayed') spark('trace', 1.2, 'var(--ui-warning)')
  if (e.type === 'steady') spark('trace', 0.7, 'var(--ui-success)')
  if (e.type === 'wave') water.value?.trigger(undefined, { preset: 'splash', intensity: 1.2 })
  if (e.type === 'frozen') frost.value?.trigger(undefined, { preset: 'freeze' })
  if (e.type === 'thawed') frost.value?.trigger(undefined, { preset: 'shatter' })
  if (e.type === 'starting') spark('burst', 0.9, 'var(--ui-warning)')
  if (e.type === 'served') spark('trace', 0.8, 'var(--ui-success)')
  if (e.type === 'timer' && device.value!.closed) spark('tick', 1)
  if (e.type === 'repaired' || e.type === 'sound') sparks.value?.trigger(undefined, { preset: 'trace', intensity: 0.7 })
})

function terminal() {
  const r = sparks.value!.$el.getBoundingClientRect()
  return { x: Math.random() < 0.5 ? r.left : r.right, y: r.top + r.height / 2 }
}

// A live junction draws an arc from the contact it leaves, and sparks on the one it reaches
watch(() => props.node?.kind === 'selector' ? state.value.selectors[props.node.id]! : undefined, (at, was) => {
  const n = props.node
  if (at === undefined || was === undefined || n?.kind !== 'selector') return
  // Only its own end counts: a cable can be live up to an open breaker further on
  if (![n.common, n.ports[at]!, n.ports[was]!].some(id => state.value.lines[id]!.hot[level.lines.find(l => l.id === id)!.from === n.id ? 0 : 1])) return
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

// The guard of a breaker that hears an arc spits as long as it lasts
const hearing = computed(() => !!device.value?.arc && phase.value === 'running')
let spitting: ReturnType<typeof setInterval> | undefined
onMounted(() => watch(hearing, (on) => {
  clearInterval(spitting)
  if (!on) return
  const spit = () => sparks.value?.trigger(terminal(), { preset: 'zap', color: 'var(--ui-error)', intensity: 0.9 })
  spit()
  spitting = setInterval(spit, 600)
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
  clearInterval(spitting)
  clearInterval(hum)
  later.forEach(clearTimeout)
})
</script>

<template>
  <ElectricSparks ref="sparks" :target="'.part'">
    <component :is="wrapper.is" :ref="wrapper.ref" class="inline-flex" v-bind="wrapper.ref === 'frost' ? { ...wrapper.props, chill } : wrapper.props">
      <button
        type="button"
        class="part block cursor-pointer select-none"
        :class="node?.kind === 'selector' || node?.kind === 'bus' || line?.device?.kind === 'switch' ? 'rounded-full' : 'rounded-xl'"
        :data-part="id"
        :data-selected="isSelected"
        :aria-label="label"
        :aria-pressed="line && line.device!.kind !== 'fuse' && line.device!.kind !== 'timer' && line.device!.kind !== 'cooler' ? device!.closed : undefined"
        @click="press"
      >
        <DeviceChip v-if="line" :def="line.device!" :device="device!" :load="flow" :live="state.lines[line.id]!.live" :oversized="oversized(level, state, line.id)" :color="color" :over="over" :frozen="frozen" :cooling="jacket?.cooling" :limit="capacityOf(level, state, line.id)" />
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
