<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { pathOf, splitPath } from '../composables/geometry'
import { useGame } from '../composables/useGame'
import type { LayoutName, LineDef } from '../sim/types'
import BoardPart from './BoardPart.vue'
import CableLayer from './CableLayer.vue'
import CableMeter from './CableMeter.vue'

const emit = defineEmits<{ inspect: [] }>()
const { level, state } = useGame()

const frame = useTemplateRef<HTMLElement>('frame')
const { width, height } = useElementSize(frame)

const layout = computed<LayoutName>(() => width.value < 700 ? 'tall' : 'wide')
const ux = computed(() => width.value / level.size[layout.value][0])
const uy = computed(() => {
  const rows = level.size[layout.value][1]
  return layout.value === 'tall' ? 60 : Math.min(96, Math.max(68, height.value / rows))
})
const boardHeight = computed(() => level.size[layout.value][1] * uy.value)

const place = ([x, y]: readonly [number, number]) => ({ left: `${x * ux.value}px`, top: `${y * uy.value}px` })
const spot = (l: LineDef, t: number) => splitPath(pathOf(level, l, layout.value), t)

const devices = computed(() => level.lines.filter(l => l.device).map(l => ({ line: l, ...spot(l, l.deviceAt?.[layout.value] ?? 0.5) })))
const meters = computed(() => level.lines.filter(l => l.meterAt).map(l => ({ line: l, ...spot(l, l.meterAt![layout.value]!) })))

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
  <section ref="frame" class="board relative w-full rounded-lg" aria-label="Mimic board" @keydown="onKeydown">
    <div v-if="width" class="relative" :style="{ height: `${boardHeight}px` }">
      <svg class="absolute inset-0 size-full" aria-hidden="true">
        <CableLayer :level="level" :layout="layout" :ux="ux" :uy="uy" :state="state" />
      </svg>
      <div v-for="n in level.nodes" :key="n.id" class="absolute flex -translate-1/2" :style="place(n.at[layout])">
        <BoardPart :node="n" :layout="layout" @inspect="emit('inspect')" />
      </div>
      <div v-for="d in devices" :key="d.line.id" class="absolute flex -translate-1/2" :style="place(d.at)">
        <BoardPart :line="d.line" :layout="layout" :vertical="d.vertical" @inspect="emit('inspect')" />
      </div>
      <div v-for="m in meters" :key="m.line.id" class="absolute flex -translate-1/2" :style="place(m.at)">
        <CableMeter :line="state.lines[m.line.id]!" :capacity="m.line.capacity" />
      </div>
    </div>
  </section>
</template>

<style>
/* Enamel tiles, as on a mosaic control panel */
.board {
  background:
    linear-gradient(rgb(0 0 0 / 0.22) 1px, transparent 1px) 0 0 / 30px 30px,
    linear-gradient(90deg, rgb(0 0 0 / 0.22) 1px, transparent 1px) 0 0 / 30px 30px,
    linear-gradient(rgb(255 255 255 / 0.035) 1px, transparent 1px) 0 1px / 30px 30px,
    var(--enamel);
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.5), 0 0 0 1px var(--desk-edge);
}
</style>
