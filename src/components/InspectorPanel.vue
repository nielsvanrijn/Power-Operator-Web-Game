<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { useGame } from '../composables/useGame'
import HoldButton from '../effects/hold-button/HoldButton.vue'
import { repairBlocker } from '../sim/engine'

const { level, state, selected, refusal, act, select } = useGame()

const node = computed(() => selected.value?.kind === 'node' ? level.nodes.find(n => n.id === selected.value!.id) : undefined)
const line = computed(() => selected.value?.kind === 'line' ? level.lines.find(l => l.id === selected.value!.id) : undefined)
const device = computed(() => line.value && state.value.devices[line.value.id])
const box = computed(() => node.value?.kind === 'box' ? state.value.boxes[node.value.id] : undefined)
const blocker = computed(() => repairBlocker(box.value))
const amps = computed(() => line.value ? Math.round(Math.abs(state.value.lines[line.value.id]!.flow)) : 0)

/** Each rating in stock once, with how many there are */
const stock = computed(() => [...new Set(level.fuseStock ?? [])].sort((a, b) => a - b)
  .map(rating => ({ rating, count: state.value.stock.filter(r => r === rating).length })))

const title = computed(() => {
  if (node.value) return node.value.label
  const d = line.value?.device
  if (!d) return ''
  return `${{ switch: 'Switch', breaker: 'Breaker', fuse: 'Fuse holder' }[d.kind]} ${d.label}`
})

const text = computed(() => {
  const s = state.value
  const n = node.value
  if (n) {
    switch (n.kind) {
      case 'source': return `Delivers up to ${n.capacity} A. Now ${Math.round(s.sources[n.id]!.output)} A.`
      case 'bus': return 'Joins every cable connected to it.'
      case 'load': return `Needs ${n.demand} A.${n.battery ? ` Its battery lasts ${n.battery} seconds without power.` : ''}${n.pumps ? ' Pumps a leaking box dry, once that box is dead.' : ''}`
      case 'earth': return 'A crew is working here and the cable is tied to earth. Sending power here is a dead short.'
      case 'selector': return 'Joins the common cable to one of the others.'
      case 'box': return box.value!.live ? 'Live. Open the switches on both sides before you lift the lid.' : box.value!.inspected ? box.value!.leaking ? 'Water is getting in here.' : box.value!.repaired ? 'Repaired and closed. It can go back into service.' : 'Dry inside, nothing wrong.' : 'Dead. You can lift the lid and look inside.'
    }
  }
  const l = line.value
  switch (l?.device?.kind) {
    case 'switch': return 'Opens or closes the cable. It gives no protection.'
    case 'breaker': return device.value!.tripped ? 'Tripped. Press once to set it to off, and again to switch it on.' : `Trips above ${l.device.rating} A, at once on a short. Now ${amps.value} A.`
    case 'fuse': return `The cable takes ${l.capacity} A. Now ${amps.value} A.`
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
  <section ref="root" class="panel p-4" aria-labelledby="inspector-title" @keydown.esc="back">
    <template v-if="selected">
      <div class="flex items-start justify-between gap-3">
        <h2 id="inspector-title" class="sign text-lg leading-none text-highlighted">{{ title }}</h2>
        <UButton icon="i-lucide-x" size="xs" color="neutral" variant="ghost" class="-my-1.5 -mr-1.5" aria-label="Close" @click="back(); select(undefined)" />
      </div>
      <p class="mt-2 text-sm/5">{{ text }}</p>

      <div v-if="line?.device?.kind === 'fuse'" data-actions class="mt-3">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Fuses in stock">
          <button
            v-for="f in stock"
            :key="f.rating"
            type="button"
            class="cartridge"
            :disabled="!f.count"
            :aria-label="`Fit ${f.rating} amp fuse, ${f.count} in stock`"
            @click="fit($event, f.rating)"
          >
            <b class="font-mono text-sm">{{ f.rating }} A</b>
            <span class="text-[11px]">{{ f.count ? `${f.count} left` : 'None' }}</span>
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

      <div v-else-if="node?.kind === 'selector'" class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Positions">
        <UButton
          v-for="(name, i) in node.portLabels"
          :key="name"
          :label="name"
          :icon="state.selectors[node.id] === i ? 'i-lucide-check' : undefined"
          size="sm"
          color="neutral"
          :variant="state.selectors[node.id] === i ? 'solid' : 'subtle'"
          :aria-pressed="state.selectors[node.id] === i"
          @click="act({ type: 'select', node: node.id, position: i })"
        />
      </div>

      <div v-else-if="node && box" data-actions class="mt-3">
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="!box.inspected"
            label="Inspect"
            icon="i-lucide-search"
            :color="box.live ? 'neutral' : 'primary'"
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
        </div>
        <p v-if="box.inspected && box.leaking && blocker" class="mt-2 flex items-center gap-1.5 text-[13px]/5 text-highlighted">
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
      <h2 id="inspector-title" class="sign text-lg leading-none text-highlighted">Part details</h2>
      <p class="mt-2 text-sm/5 text-muted">Press a part of the board to work it, or to read what it does.</p>
    </template>
    <p v-if="refusal" class="mt-3 flex items-start gap-1.5 text-[13px]/5 text-error" role="alert">
      <UIcon name="i-lucide-ban" class="mt-0.5 size-3.5 shrink-0" />{{ refusal }}
    </p>
  </section>
</template>

<style>
.cartridge {
  display: flex;
  min-width: 3.6rem;
  min-height: 2.75rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  color: #26231a;
  line-height: 1.25;
  background: var(--brass-tube) 0 0 / 7px 100% no-repeat, var(--brass-tube) 100% 0 / 7px 100% no-repeat, linear-gradient(#d9cfb4, #fffaf0 28%, #ece2c9 60%, #b5a98a);
  box-shadow: 0 2px 4px rgb(0 0 0 / 0.55);
  cursor: pointer;
}

.cartridge:hover { filter: brightness(1.08); }
.cartridge:active { translate: 0 1px; }
.cartridge:focus-visible { outline: 3px solid var(--cream); outline-offset: 2px; }
.cartridge:disabled { color: var(--engraved); background: var(--well); box-shadow: inset 0 0 0 1px var(--desk-edge); cursor: not-allowed; filter: none; }
</style>
