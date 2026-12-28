<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { lasting, minutesLabel, timeOfDay } from '../composables/clock'
import { partLabel } from '../composables/messages'
import { backAt, balanceOf, hzLabel } from '../composables/frequency'
import { useGame } from '../composables/useGame'
import HoldButton from '../effects/hold-button/HoldButton.vue'
import { demandOf, minuteOf } from '../sim/clock'
import { capacityOf, coolantLasts, COOLING, icesBelow } from '../sim/cooling'
import { clampBlocker, repairBlocker } from '../sim/engine'
import { ARCS_FROM, GUARD_TIME, loadOf } from '../sim/joints'
import type { Cooling, LoadDef, StoreMode } from '../sim/types'

const { level, state, selected, refusal, act, select } = useGame()

const node = computed(() => selected.value?.kind === 'node' ? level.nodes.find(n => n.id === selected.value!.id) : undefined)
const line = computed(() => selected.value?.kind === 'line' ? level.lines.find(l => l.id === selected.value!.id) : undefined)
const device = computed(() => line.value && state.value.devices[line.value.id])
const box = computed(() => node.value?.kind === 'box' ? state.value.boxes[node.value.id] : undefined)
const blocker = computed(() => box.value && repairBlocker(level, state.value, node.value!.id))
const hose = level.nodes.some(n => n.kind === 'load' && n.hose)
const boxes = level.nodes.filter(n => n.kind === 'box')
const joint = computed(() => node.value?.kind === 'joint' ? state.value.joints[node.value.id] : undefined)
const clampless = computed(() => node.value && clampBlocker(state.value, node.value.id))
const amps = computed(() => line.value ? Math.round(Math.abs(state.value.lines[line.value.id]!.flow)) : 0)

/** Each rating in stock once, with how many there are */
const stock = computed(() => [...new Set(level.fuseStock ?? [])].sort((a, b) => a - b)
  .map(rating => ({ rating, count: state.value.stock.filter(r => r === rating).length })))

/** Everything a short behind this fuse would also run through */
const above = computed(() => {
  const list: string[] = []
  for (let at = line.value?.from; at;) {
    const l = level.lines.find(x => x.to === at)
    const d = l && state.value.devices[l.id]
    if (l?.device && d && (l.device.kind === 'breaker' || l.device.kind === 'fuse')) list.unshift(`${l.device.label} ${d.rating === null ? 'empty' : `${d.rating} A`}`)
    at = l?.from
  }
  return list.join(', ')
})

const title = computed(() => {
  if (node.value) return node.value.label
  const d = line.value?.device
  if (!d) return ''
  return `${{ switch: 'Switch', breaker: 'Breaker', fuse: 'Fuse holder', timer: 'Timer', cooler: 'Cooling jacket' }[d.kind]} ${d.label}`
})

/** A timer that has started stays where it is */
const movable = computed(() => state.value.tick === 0 || device.value!.from! > minuteOf(level, state.value))

const MODES: { mode: StoreMode, label: string }[] = [{ mode: 'charge', label: 'Charge' }, { mode: 'supply', label: 'Supply' }, { mode: 'rest', label: 'Rest' }]

const SETTINGS: Cooling[] = [0, 1, 2]
const modes = computed(() => node.value?.kind === 'chiller' ? [{ mode: 'charge' as const, label: 'Make coolant' }, { mode: 'rest' as const, label: 'Rest' }]
  : node.value?.kind === 'store' && node.value.fuel ? [{ mode: 'supply' as const, label: 'Run' }, { mode: 'rest' as const, label: 'Stop' }] : MODES)
const lasts = computed(() => {
  const seconds = coolantLasts(level, state.value)
  return seconds === Infinity ? '' : ` At this rate it lasts ${lasting(level, seconds)}.`
})

function aboutLoad(n: LoadDef) {
  if (n.bank) return `Draws ${n.demand} A, only to test what is in front of it.`
  const parts = [n.jobs
    ? n.jobs.map(j => `Needs ${n.demand} A for ${minutesLabel(j.minutes)}, between ${timeOfDay(j.from)} and ${timeOfDay(j.to)}.`).join(' ')
    : `Needs ${Math.round(demandOf(level, state.value, n))} A${n.profile ? ' now, and changes through the day' : ''}.`]
  if (n.motor) parts.push(`Its motor takes ${n.motor.amps} A for the first ${n.motor.seconds} seconds.`)
  if (n.battery) parts.push(`Lasts ${lasting(level, n.battery)} without power.`)
  if (n.hose) parts.push('Its one hose pumps a box dry, once that box is dead.')
  else if (n.pumps) parts.push('Pumps a leaking box dry, once that box is dead.')
  return parts.join(' ')
}

const text = computed(() => {
  const s = state.value
  const n = node.value
  if (n) {
    switch (n.kind) {
      case 'source': if (backAt(level, s, n)) return `Out of service. It is back at ${backAt(level, s, n)}.`
        return `Delivers up to ${n.capacity} A. Now ${Math.round(s.sources[n.id]!.output)} A.`
      case 'bus': return 'Joins every cable connected to it.'
      case 'load': return aboutLoad(n)
      case 'joint': {
        const j = joint.value!
        const load = `Carries ${Math.round(loadOf(level, s, n.id))} A. `
        if (j.replaced) return `${load}It has a new clamp.`
        return load + (j.sound ? `It took ${ARCS_FROM} A in silence, so the clamp is sound.` : `A loose clamp only arcs from ${ARCS_FROM} A. Two seconds of that in silence, and it is sound.`)
      }
      case 'renewable': return `Feeds in whatever the weather gives, as long as the grid is live. Now ${Math.round(s.feeds[n.id]!)} A.`
      case 'store': {
        const { charge } = s.stores[n.id]!
        if (n.fuel) return `Gives ${n.supply} A while it runs. The tank has fuel for ${minutesLabel(charge / n.supply * 60)}.`
        return `Holds ${charge.toFixed(charge < 10 ? 1 : 0)} of ${n.capacity} Ah. Charging takes ${n.charging} A, supplying gives ${n.supply} A.`
      }
      case 'chiller': return `Holds ${Math.floor(s.stores[n.id]!.charge)} of ${n.capacity} l of coolant.${lasts.value} Making more takes ${n.charging} A, and stops once the tank is full.`
      case 'flywheel': return `Its speed is the frequency of the grid, now ${hzLabel(s.hz)}. ${{ up: `It takes up ${balanceOf(level, s).text.replace(' over', '')} that nobody uses, and speeds up.`, down: `It gives the ${balanceOf(level, s).text.replace(' short', '')} that is missing, and slows down.`, level: balanceOf(level, s).text === 'In balance' ? 'As much is made as is used, so it keeps its speed.' : 'The mainland keeps it at 50 Hz.' }[balanceOf(level, s).way]} At 48 or 52 Hz everything shuts down.`
      case 'earth': return n.during ? `A crew works on this cable from ${timeOfDay(n.during[0])} to ${timeOfDay(n.during[1])}. Power from either side is then a dead short.` : 'A crew is working here and the cable is tied to earth. Sending power here is a dead short.'
      case 'selector': return 'Joins the common cable to one of the others.'
      case 'box': return box.value!.live ? 'Live. Open the switches on both sides before you lift the lid.' : box.value!.inspected ? box.value!.leaking ? 'Water is getting in here.' : box.value!.repaired ? 'Repaired and closed. It can go back into service.' : 'Dry inside, nothing wrong.' : 'Dead. You can lift the lid and look inside.'
    }
  }
  const l = line.value
  switch (l?.device?.kind) {
    case 'switch': return 'Opens or closes the cable. It gives no protection.'
    case 'breaker': return device.value!.tripped ? 'Tripped. Press once to set it to off, and again to switch it on.' : `Trips above ${l.device.rating} A, at once on a short${level.loose ? `, and after ${GUARD_TIME} s of arcing` : ''}. Now ${amps.value} A.`
    case 'timer': return `Closes at ${timeOfDay(device.value!.from!)} and opens at ${timeOfDay(device.value!.from! + l.device.minutes)}.${movable.value ? ' Drag its bar in the plan, or move it here.' : ''}`
    case 'cooler': {
      const { cooling } = s.jackets[l.id]!
      const cold = cooling ? ` Below ${icesBelow(l.capacity, cooling)} A this is too cold, and ${partLabel(level, l.device.ices)} freezes.` : ''
      return `The cable takes ${capacityOf(level, s, l.id)} A now, and carries ${amps.value} A.${cold}${lasts.value}`
    }
    case 'fuse': return `The cable takes ${l.capacity} A. Now ${amps.value} A.${above.value ? ` Fed through ${above.value}.` : ''}`
  }
  return ''
})

const root = useTemplateRef<HTMLElement>('root')

/** Moves the keyboard into the panel, to its first action */
async function focus() {
  await nextTick()
  root.value?.querySelector<HTMLElement>('[data-actions] button:not(:disabled)')?.focus()
}

function back() {
  const id = selected.value?.id
  if (id) document.querySelector<HTMLElement>(`[data-part="${id}"]`)?.focus()
}

/** Fits a fuse; from the keyboard that also returns to the holder on the board */
function fit(e: MouseEvent, rating: number | null) {
  if (act({ type: 'fuse', line: line.value!.id, rating }) && e.detail === 0) back()
}

function repair(id: string) {
  if (act({ type: 'repair', node: id })) back()
}

defineExpose({ focus })
</script>

<template>
  <section ref="root" class="panel px-4 py-3" aria-labelledby="inspector-title" @keydown.esc="back">
    <template v-if="selected">
      <div class="flex items-start justify-between gap-3">
        <h2 id="inspector-title" class="panel-title">{{ title }}</h2>
        <UButton icon="i-lucide-x" size="xs" color="neutral" variant="ghost" class="-my-0.5 -mr-1.5 max-[1199px]:-my-2.5 max-[1199px]:-mr-3" aria-label="Close" @click="back(); select(undefined)" />
      </div>
      <p class="mt-1">{{ text }}</p>

      <div v-if="line?.device?.kind === 'fuse'" data-actions class="mt-3">
        <div class="well grid grid-cols-2 gap-px p-1 max-[1199px]:grid-cols-3" role="group" aria-label="Fuses in stock">
          <button
            v-for="f in stock"
            :key="f.rating"
            type="button"
            class="fuse-option"
            :disabled="!f.count"
            :aria-label="`Fit ${f.rating} amp fuse, ${f.count} in stock`"
            @click="fit($event, f.rating)"
          >
            <span class="font-medium">{{ f.rating }} A</span>
            <UIcon v-if="device!.rating === f.rating && !device!.blown" name="i-lucide-check" class="size-3.5 text-primary" />
            <span class="ml-auto text-dimmed">{{ f.count ? `${f.count} left` : 'None' }}</span>
          </button>
        </div>
        <UButton
          v-if="device!.rating !== null"
          :label="device!.blown ? 'Remove blown fuse' : `Pull the ${device!.rating} A fuse`"
          icon="i-lucide-unplug"
          size="sm"
          color="neutral"
          variant="subtle"
          class="mt-2.5"
          @click="fit($event, null)"
        />
      </div>

      <div v-else-if="node?.kind === 'selector'" data-actions class="mt-3 flex flex-wrap gap-0.5" role="group" aria-label="Positions">
        <button
          v-for="(name, i) in node.portLabels"
          :key="name"
          type="button"
          class="position"
          :aria-pressed="state.selectors[node.id] === i"
          @click="act({ type: 'select', node: node.id, position: i })"
        >
          <UIcon v-if="state.selectors[node.id] === i" name="i-lucide-check" class="size-3.5" />{{ name }}
        </button>
      </div>

      <div v-else-if="node?.kind === 'store' || node?.kind === 'chiller'" data-actions class="mt-3 flex flex-wrap gap-0.5" role="group" aria-label="What it does">
        <button
          v-for="m in modes"
          :key="m.mode"
          type="button"
          class="position"
          :aria-pressed="state.stores[node.id]!.mode === m.mode"
          @click="act({ type: 'mode', node: node.id, mode: m.mode })"
        >
          <UIcon v-if="state.stores[node.id]!.mode === m.mode" name="i-lucide-check" class="size-3.5" />{{ m.label }}
        </button>
      </div>

      <div v-else-if="line?.device?.kind === 'cooler'" data-actions class="mt-3 flex flex-wrap gap-0.5" role="group" aria-label="Cooling">
        <button
          v-for="c in SETTINGS"
          :key="c"
          type="button"
          class="position"
          :aria-pressed="state.jackets[line.id]!.cooling === c"
          @click="act({ type: 'cool', line: line.id, cooling: c })"
        >
          <UIcon v-if="state.jackets[line.id]!.cooling === c" name="i-lucide-check" class="size-3.5" />{{ COOLING[c].label }}, {{ line.capacity * COOLING[c].limit }} A
        </button>
      </div>

      <div v-else-if="line?.device?.kind === 'timer' && movable" data-actions class="mt-3 flex gap-2">
        <UButton v-for="by in [-15, 15]" :key="by" :label="by < 0 ? '15 min earlier' : '15 min later'" :icon="by < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" size="sm" color="neutral" variant="subtle" @click="act({ type: 'program', line: line.id, from: device!.from! + by })" />
      </div>

      <div v-else-if="node?.kind === 'load' && node.bank" data-actions class="mt-3 flex flex-wrap gap-0.5" role="group" aria-label="Load bank">
        <button
          v-for="on in [true, false]"
          :key="String(on)"
          type="button"
          class="position"
          :aria-pressed="!!state.loads[node.id]!.on === on"
          @click="act({ type: 'test', node: node.id, on })"
        >
          <UIcon v-if="!!state.loads[node.id]!.on === on" name="i-lucide-check" class="size-3.5" />{{ on ? `On, ${node.demand} A` : 'Off' }}
        </button>
      </div>

      <div v-else-if="node?.kind === 'load' && node.hose" data-actions class="mt-3 flex flex-wrap gap-0.5" role="group" aria-label="Lay the hose to">
        <button
          v-for="b in boxes"
          :key="b.id"
          type="button"
          class="position"
          :aria-pressed="state.hose === b.id"
          @click="act({ type: 'hose', node: b.id })"
        >
          <UIcon v-if="state.hose === b.id" name="i-lucide-check" class="size-3.5" />{{ b.label }}
        </button>
      </div>

      <div v-else-if="node && joint && !joint.replaced" data-actions class="mt-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <HoldButton
            label="Hold to replace the clamp"
            confirmed-label="Replaced"
            description="Hold to replace the clamp"
            confirmed-text="Clamp replaced"
            icon="i-lucide-wrench"
            color="primary"
            variant="solid"
            :duration="1500"
            :disabled="!!clampless"
            @confirm="repair(node.id)"
          />
          <span class="text-xs text-muted tabular-nums">{{ state.clamps }} left</span>
        </div>
        <p v-if="clampless" class="mt-2 flex items-center gap-1.5 text-highlighted">
          <UIcon name="i-lucide-lock" class="size-3.5 shrink-0" />{{ clampless }}
        </p>
      </div>

      <div v-else-if="node && box" data-actions class="mt-3">
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="!box.inspected"
            label="Inspect"
            icon="i-lucide-search"
            color="neutral"
            :variant="box.live ? 'subtle' : 'solid'"
            @click="act({ type: 'inspect', node: node.id })"
          />
          <HoldButton
            v-if="box.inspected && box.leaking"
            label="Hold to repair"
            confirmed-label="Repaired"
            description="Hold to repair the box"
            confirmed-text="Box repaired"
            icon="i-lucide-wrench"
            color="primary"
            variant="solid"
            :duration="1500"
            :disabled="!!blocker"
            @confirm="repair(node.id)"
          />
          <UButton v-if="hose && box.leaking && state.hose !== node.id" label="Lay the hose here" icon="i-lucide-waves-arrow-down" color="neutral" variant="subtle" @click="act({ type: 'hose', node: node.id })" />
        </div>
        <p v-if="box.inspected && box.leaking && blocker" class="mt-2 flex items-center gap-1.5 text-highlighted">
          <UIcon name="i-lucide-lock" class="size-3.5 shrink-0" />{{ blocker }}
        </p>
      </div>

      <UButton
        v-else-if="node?.kind === 'source' && state.sources[node.id]!.tripped"
        label="Restart the source"
        icon="i-lucide-rotate-ccw"
        class="mt-3"
        @click="act({ type: 'reset-source', node: node.id })"
      />
    </template>
    <template v-else>
      <h2 id="inspector-title" class="panel-title">Part details</h2>
      <p class="mt-1 text-muted">Press a part of the board to work it, or to read what it does.</p>
    </template>
    <p v-if="refusal" class="mt-3 flex items-start gap-1.5 text-error" role="alert">
      <UIcon name="i-lucide-ban" class="mt-0.5 size-3.5 shrink-0" />{{ refusal }}
    </p>
  </section>
</template>

<style>
.fuse-option {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--ui-text-highlighted);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.fuse-option:hover, .position[aria-pressed="true"] { background: rgb(255 255 255 / 0.1); }
.fuse-option:disabled { opacity: 0.4; background: none; cursor: not-allowed; }

.position {
  display: inline-flex;
  height: 28px;
  align-items: center;
  gap: 5px;
  padding: 0 10px;
  border-radius: 7px;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.position:hover, .position[aria-pressed="true"] { color: var(--ui-text-highlighted); }
.fuse-option:focus-visible, .position:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -1px; }

@media (max-width: 1199px) {
  .fuse-option, .position { height: 40px; }
  .fuse-option { gap: 4px; padding: 0 7px; }
}
</style>
