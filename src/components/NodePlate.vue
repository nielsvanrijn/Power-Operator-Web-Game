<script setup lang="ts">
import { computed } from 'vue'
import { leaves } from '../composables/geometry'
import { useGame } from '../composables/useGame'
import type { LayoutName, NodeDef } from '../sim/types'

const props = defineProps<{ node: NodeDef, layout: LayoutName }>()
const { level, state } = useGame()

const source = computed(() => state.value.sources[props.node.id])
const load = computed(() => state.value.loads[props.node.id])
const box = computed(() => state.value.boxes[props.node.id])

/** The bar on the knob runs from the common cable to the chosen one */
const knob = computed(() => {
  const n = props.node
  if (n.kind !== 'selector') return
  const to = (id: string) => {
    const [x, y] = leaves(level, level.lines.find(l => l.id === id)!, n.id, props.layout)
    return { x: 32 + x * 32, y: 32 + y * 32 }
  }
  const chosen = n.ports[state.value.selectors[n.id]!]!
  const line = level.lines.find(l => l.id === n.common)!
  const live = state.value.lines[n.common]!.hot[line.from === n.id ? 0 : 1]
  return { common: to(n.common), chosen: to(chosen), ports: n.ports.map(to), live, name: n.portLabels[state.value.selectors[n.id]!] }
})

const needle = computed(() => {
  const n = props.node
  return n.kind === 'source' ? -60 + 120 * Math.min(1.1, (source.value?.output ?? 0) / n.capacity) : 0
})
</script>

<template>
  <span v-if="node.kind === 'source'" class="plate block px-2 pt-1.5 pb-1.5 text-center" :class="layout === 'tall' ? 'flex w-39 items-center gap-2.5' : 'w-24'">
    <svg viewBox="0 0 80 40" class="mx-auto block" :class="layout === 'tall' ? 'w-16' : 'w-20'" aria-hidden="true">
      <path d="M8 38a32 32 0 0 1 64 0z" fill="url(#dial)" stroke="url(#brass)" stroke-width="2.5" />
      <path d="M12.3 22 A32 32 0 0 1 67.7 22" fill="none" stroke="#26231a" stroke-width="1.5" stroke-dasharray="1.5 5.2" />
      <path d="M59 13.5 A31 31 0 0 1 67.7 22" fill="none" stroke="#c4452a" stroke-width="4" />
      <path d="M40 38V11" stroke="#26231a" stroke-width="2" class="needle" :style="{ rotate: `${needle}deg` }" />
      <circle cx="40" cy="38" r="4" fill="#26231a" />
    </svg>
    <span class="block flex-1">
      <span class="sign mt-1 block text-[15px] leading-none text-highlighted">{{ node.label }}</span>
      <span class="mt-1 block font-mono text-[11px] leading-none whitespace-nowrap text-muted">
        <b v-if="source!.tripped" class="text-error">Tripped</b>
        <template v-else>{{ Math.round(source!.output) }}/{{ node.capacity }} A</template>
      </span>
    </span>
  </span>

  <span v-else-if="node.kind === 'bus'" class="bus plate sign flex h-9 min-w-9 items-center justify-center px-2 text-[14px] text-highlighted">{{ node.label }}</span>

  <span v-else-if="node.kind === 'selector'" class="relative block size-16">
    <svg viewBox="0 0 64 64" class="knob block size-16" aria-hidden="true">
      <circle cx="32" cy="32" r="30.5" class="knob-ring" />
      <circle cx="32" cy="32" r="27.5" class="knob-well" />
      <circle v-for="(p, i) in knob!.ports" :key="i" :cx="p.x + (32 - p.x) * 0.16" :cy="p.y + (32 - p.y) * 0.16" r="3.2" class="knob-port" />
      <circle cx="32" cy="32" r="22" class="knob-cap" />
      <path :d="`M${knob!.common.x} ${knob!.common.y}L32 32L${knob!.chosen.x} ${knob!.chosen.y}`" class="knob-bar-edge" />
      <path :d="`M${knob!.common.x} ${knob!.common.y}L32 32L${knob!.chosen.x} ${knob!.chosen.y}`" class="knob-bar" :class="{ 'knob-live': knob!.live }" />
    </svg>
    <span class="sign absolute -left-2.5 rounded-sm bg-(--well) px-1.5 py-0.5 text-[14px] leading-none text-highlighted" :class="layout === 'tall' ? '-bottom-2.5' : '-top-2.5'">{{ node.label }}</span>
  </span>

  <span v-else-if="node.kind === 'load'" class="load plate flex w-25 flex-col items-center px-1.5 py-1.5" :class="{ 'load-on': load!.supplied }">
    <span class="flex items-center gap-1.5">
      <span class="jewel"><UIcon :name="node.icon" class="size-4.5" /></span>
      <span class="font-mono text-[11.5px] text-muted">{{ node.demand }} A</span>
    </span>
    <span class="sign mt-1 text-[15px] leading-none whitespace-nowrap text-highlighted">{{ node.label }}</span>
    <span class="load-state mt-1 flex items-center gap-1 text-[11px] leading-none">
      <template v-if="load!.supplied"><UIcon name="i-lucide-lightbulb" class="size-3" />Power</template>
      <template v-else-if="node.battery"><UIcon name="i-lucide-battery-warning" class="size-3" />Battery {{ Math.ceil(load!.battery) }} s</template>
      <template v-else><UIcon name="i-lucide-lightbulb-off" class="size-3" />No power</template>
    </span>
  </span>

  <span v-else-if="node.kind === 'box'" class="box plate relative block h-15 w-24 overflow-hidden px-2 pt-2 text-center" :class="{ 'box-live': box!.live }">
    <span v-if="box!.inspected && box!.water > 0.02" class="box-water absolute inset-x-0 bottom-0" :style="{ height: `${box!.water * 100}%` }" aria-hidden="true" />
    <i v-for="i in 4" :key="i" class="box-screw" aria-hidden="true" />
    <span class="sign relative block text-[15px] leading-none text-highlighted">{{ node.label }}</span>
    <span class="relative mt-1.5 flex items-center justify-center gap-1 text-[11px] leading-none">
      <template v-if="box!.inspected && box!.leaking"><UIcon name="i-lucide-droplets" class="size-3" />Leak {{ Math.round(box!.water * 100) }} %</template>
      <template v-else-if="box!.repaired"><UIcon name="i-lucide-wrench" class="size-3" />Repaired</template>
      <template v-else-if="box!.inspected"><UIcon name="i-lucide-check" class="size-3" />Sound</template>
      <template v-else>Closed lid</template>
    </span>
    <span class="relative mt-1 block text-[11px] leading-none" :class="box!.live ? 'text-primary' : 'text-default'">{{ box!.live ? 'Live' : box!.isolated ? 'Isolated' : 'Dead' }}</span>
  </span>

  <span v-else class="earth block w-25 rounded-md p-1">
    <span class="block rounded-sm bg-(--well) px-1 py-1.5 text-center">
      <span class="sign flex items-center justify-center gap-1 text-[15px] leading-none text-highlighted">
        <svg viewBox="0 0 14 14" class="size-3.5" aria-hidden="true"><path d="M7 1v6M1.5 7h11M3.5 10h7M5.5 13h3" stroke="currentColor" stroke-width="1.6" fill="none" /></svg>
        {{ node.label }}
      </span>
      <span class="mt-1 block text-[11px] leading-none text-muted">Earthed, crew</span>
    </span>
  </span>
</template>

<style>
.needle {
  transform-origin: 40px 38px;
  transition: rotate 0.35s cubic-bezier(0.3, 1.4, 0.5, 1);
}

.bus { background: linear-gradient(160deg, #7d6a45, #59482b 45%, #35291a); }

.knob { filter: drop-shadow(0 6px 5px rgb(0 0 0 / 0.55)); }
.knob-ring { fill: url(#brass); stroke: #0c1412; }
.knob-well { fill: #141b18; }
.knob-port { fill: var(--well); stroke: var(--engraved); stroke-width: 1.2; }
.knob-cap { fill: url(#steel); stroke: #0a0f0d; stroke-width: 1.5; }
.knob-bar, .knob-bar-edge { fill: none; stroke-linejoin: round; stroke-width: 7; stroke: var(--cream); }
.knob-bar-edge { stroke-width: 12; stroke: #0c1412; }
.knob-live { stroke: var(--live); }

/* A glass lamp in a brass ring, with the site's symbol etched in it */
.jewel {
  display: grid;
  width: 1.75rem;
  height: 1.75rem;
  place-items: center;
  border: 2px solid transparent;
  border-radius: 50%;
  color: #a9b8b0;
  background: radial-gradient(70% 45% at 50% 12%, rgb(255 255 255 / 0.3), transparent) padding-box, linear-gradient(#0f1614, #33433d) padding-box, var(--brass) border-box;
  box-shadow: 0 2px 4px rgb(0 0 0 / 0.6);
}
.load-state { color: var(--engraved); }
.load-on { box-shadow: inset 0 0 0 3px #131917, inset 0 0 14px -2px color-mix(in oklab, var(--live) 45%, transparent), 0 2px 0 #0a100e, 0 0 20px -3px color-mix(in oklab, var(--live) 55%, transparent); }
.load-on::after { background: var(--live); }
.load-on .load-state { color: var(--live); }
.load-on .jewel {
  color: #2b1a02;
  background: radial-gradient(70% 45% at 50% 12%, #fffdf2, transparent) padding-box, radial-gradient(circle at 50% 100%, #ffeeb0, transparent 65%) padding-box, linear-gradient(#d18a1a, #ffc648) padding-box, var(--brass) border-box;
  box-shadow: 0 0 12px var(--live);
}

.box { background: linear-gradient(160deg, #6a746e, #47504c 40%, #2f3633); }
.box-water {
  background: color-mix(in oklab, var(--water) 26%, #17323e);
  border-top: 2px solid var(--water);
  transition: height 0.2s linear;
}
.box-screw {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: linear-gradient(45deg, transparent 42%, #2a1d0c 42% 58%, transparent 58%), radial-gradient(circle at 35% 30%, #f0d9a4, #8a6630);
  box-shadow: 0 1px 1px rgb(0 0 0 / 0.6);
}
.box-screw:nth-of-type(1) { top: 5px; left: 5px; }
.box-screw:nth-of-type(2) { top: 5px; right: 5px; }
.box-screw:nth-of-type(3) { bottom: 5px; left: 5px; }
.box-screw:nth-of-type(4) { bottom: 5px; right: 5px; }

.earth { background: repeating-linear-gradient(135deg, #d9a93f 0 7px, #1c1a13 7px 14px); }
</style>
