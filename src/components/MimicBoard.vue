<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { leaves, scaleOf, splitFree, WIDE_FROM } from '../composables/geometry'
import { deviceSize, nodeSize, toneColor } from '../composables/parts'
import { hotMap, surgesOf, type HotMap, type Surges } from '../composables/surge'
import { stamp } from '../composables/clock'
import { nextMark } from '../composables/plan'
import { useGame } from '../composables/useGame'
import { capacityOf } from '../sim/cooling'
import { traceFeeds } from '../sim/feed'
import type { LayoutName, LineDef } from '../sim/types'
import BoardPart from './BoardPart.vue'
import CableBolts from './CableBolts.vue'
import CableLayer from './CableLayer.vue'
import CableMeter from './CableMeter.vue'
import StatusPills from './StatusPills.vue'

const emit = defineEmits<{ inspect: [] }>()
const { level, state, phase, powered, hurry, skip, togglePause } = useGame()
const draining = computed(() => level.nodes.some(n => n.kind === 'load' && n.battery && !state.value.loads[n.id]!.supplied))

const planning = computed(() => !!level.planFirst && phase.value === 'paused' && state.value.tick === 0)
const coming = computed(() => nextMark(level, state.value))

const frame = useTemplateRef<HTMLElement>('frame')
const { width, height } = useElementSize(frame)

const layout = computed<LayoutName>(() => width.value < WIDE_FROM ? 'tall' : 'wide')
const scale = computed(() => scaleOf(level, layout.value, width.value, height.value))
const size = computed(() => {
  const [columns, rows] = level.size[layout.value]
  return { width: `${columns * scale.value.ux}px`, height: `${rows * scale.value.uy}px` }
})

const px = ([x, y]: readonly [number, number]) => ({ left: `${x}px`, top: `${y}px` })
const place = ([x, y]: readonly [number, number]) => px([x * scale.value.ux, y * scale.value.uy])
const spot = (l: LineDef, t?: number) => splitFree(level, l, layout.value, scale.value, t)

const devices = computed(() => level.lines.filter(l => l.device).map(l => ({ line: l, ...spot(l, l.deviceAt?.[layout.value]) })))
const meters = computed(() => level.lines.filter(l => l.meterAt).map(l => ({ line: l, ...spot(l, l.meterAt![layout.value]) })))

const feeds = computed(() => traceFeeds(level, state.value))
const lineColor = (l: LineDef) => toneColor(feeds.value.lines[l.id]![0] ?? feeds.value.lines[l.id]![1])

/* Runs before the render, so everything that turns live knows when the power gets there */
const hot = ref<HotMap>(hotMap(state.value))
const surges = ref<Surges>({ lines: {}, nodes: {} })
watch(() => JSON.stringify(hotMap(state.value)), () => {
  const now = hotMap(state.value)
  surges.value = surgesOf(level, layout.value, scale.value, hot.value, now)
  hot.value = now
})
const portDelay = (line: string, half: number, atDevice: boolean) => {
  const s = surges.value.lines[line]?.[half]
  return s ? s.delay + (atDevice === (half === 0) !== s.reverse ? s.duration : 0) : 0
}

/** A port wherever a cable meets a part: filled in its colour when live, hollow when dead */
const ports = computed(() => level.lines.flatMap((l) => {
  const { hot } = state.value.lines[l.id]!
  const tones = feeds.value.lines[l.id]!
  const list = [l.from, l.to].flatMap((id, i) => {
    const node = level.nodes.find(n => n.id === id)!
    if (node.kind === 'bus') return []
    const [w, h] = nodeSize(node, layout.value)
    const [dx, dy] = leaves(level, l, id, layout.value)
    const [x, y] = node.at[layout.value]
    return [{ x: x * scale.value.ux + dx * w / 2, y: y * scale.value.uy + dy * h / 2, hot: hot[i]!, color: toneColor(tones[i]), delay: portDelay(l.id, i, false) }]
  })
  if (l.device) {
    const { at: [x, y], vertical, before } = spot(l, l.deviceAt?.[layout.value])
    const [w, h] = deviceSize(l.device.kind)
    // The first half ends on the side the cable comes from
    const [fromX, fromY] = before.at(-2)!
    const [sx, sy] = [Math.sign(fromX - x), Math.sign(fromY - y)]
    for (const i of [0, 1]) {
      const k = i ? -1 : 1
      list.push({ x: x + (vertical ? 0 : k * sx * w / 2), y: y + (vertical ? k * sy * h / 2 : 0), hot: hot[i]!, color: toneColor(tones[i]), delay: portDelay(l.id, i, true) })
    }
  }
  return list
}))

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Arrow keys move to the nearest part in that direction */
function onKeydown(e: KeyboardEvent) {
  const step = STEPS[e.key]
  const from = (e.target as HTMLElement).closest<HTMLElement>('[data-part]')
  if (!step || !from || !frame.value) return
  e.preventDefault()
  const centre = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2] as const
  }
  const [x, y] = centre(from)
  let best: HTMLElement | undefined
  let score = Infinity
  for (const el of frame.value.querySelectorAll<HTMLElement>('[data-part]')) {
    const [ex, ey] = centre(el)
    const along = (ex - x) * step[0] + (ey - y) * step[1]
    const aside = Math.abs((ex - x) * step[1] + (ey - y) * step[0])
    if (el === from || along < 8 || along + aside * 2 >= score) continue
    score = along + aside * 2
    best = el
  }
  best?.focus()
}
</script>

<template>
  <section class="board panel flex w-full flex-col" :data-paused="phase === 'paused' || undefined" aria-labelledby="board-title" @keydown="onKeydown">
    <header class="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2">
      <h2 id="board-title" class="panel-title">Grid</h2>
      <template v-if="level.clock">
        <span v-if="planning" class="text-xs">The clock waits while you plan</span>
        <template v-else>
          <span v-if="phase === 'paused'" class="pill pill-paused"><UIcon name="i-lucide-pause" class="size-3" />Paused</span>
          <span v-if="coming" class="text-xs tabular-nums"><b class="font-medium text-highlighted">{{ stamp(level, coming.at) }}</b> {{ coming.text }}</span>
          <span v-else class="text-xs">Shift is over once all is in order</span>
        </template>
        <UButton
          v-if="planning || coming"
          :label="planning ? 'Start the night' : hurry ? 'Stop' : 'Skip ahead'"
          :icon="planning ? 'i-lucide-play' : hurry ? 'i-lucide-pause' : 'i-lucide-fast-forward'"
          size="xs"
          color="neutral"
          data-guide="skip"
          :variant="planning ? 'solid' : hurry ? 'subtle' : 'soft'"
          :disabled="phase !== 'running' && phase !== 'paused'"
          :title="planning ? undefined : 'Runs the clock fast until something needs you'"
          @click="planning ? togglePause() : skip()"
        />
      </template>
      <span v-else-if="phase === 'paused'" class="pill pill-paused"><UIcon name="i-lucide-pause" class="size-3" />Paused, the board still works</span>
      <span v-else class="text-xs text-muted">{{ powered ? 'On load' : draining ? 'Board dead, a battery is running' : 'Board dead, safe to plan' }}</span>
      <StatusPills class="sm:ml-auto" data-guide="faults" />
    </header>
    <div ref="frame" class="board-field relative flex min-h-0 flex-1 items-center justify-center">
      <div v-if="width" class="relative shrink-0" :style="size">
        <svg class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <CableLayer :level="level" :layout="layout" :ux="scale.ux" :uy="scale.uy" :state="state" :surges="surges" />
        </svg>
        <CableBolts :layout="layout" :scale="scale" :surges="surges" :hot="hot" />
        <div v-for="n in level.nodes" :key="n.id" class="absolute flex -translate-1/2" :style="place(n.at[layout])">
          <BoardPart :node="n" :layout="layout" :color="toneColor(feeds.nodes.get(n.id))" :delay="surges.nodes[n.id]" @inspect="emit('inspect')" />
        </div>
        <div v-for="d in devices" :key="d.line.id" class="absolute flex -translate-1/2" :style="px(d.at)">
          <BoardPart :line="d.line" :layout="layout" :color="lineColor(d.line)" @inspect="emit('inspect')" />
        </div>
        <svg class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <circle v-for="(p, i) in ports" :key="i" :cx="p.x" :cy="p.y" r="3.25" class="port" :style="{ stroke: p.hot ? p.color : undefined, fill: p.hot ? p.color : undefined, transitionDelay: p.hot ? `${p.delay}s` : undefined }" />
        </svg>
        <div v-for="m in meters" :key="m.line.id" class="absolute flex -translate-1/2" :style="px(m.at)" :data-meter="m.line.id">
          <CableMeter :line="state.lines[m.line.id]!" :capacity="capacityOf(level, state, m.line.id)" :color="lineColor(m.line)" />
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.board-field {
  border-radius: 0 0 14px 14px;
  background: radial-gradient(circle, rgb(255 255 255 / 0.055) 1px, transparent 1.2px) 0 0 / 20px 20px;
  box-shadow: inset 0 0.5px 0 var(--pw-line);
}

.port {
  fill: var(--pw-card);
  stroke: rgb(255 255 255 / 0.45);
  stroke-width: 1.5;
  transition: fill 200ms ease, stroke 200ms ease;
}

.pill.pill-paused { color: #000; background: var(--ui-text-highlighted); }

.board[data-paused] .cable-flow path { animation-play-state: paused; }
</style>
