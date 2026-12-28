<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { play } from '../audio/player'
import { createBolts, type BoltOptions } from '../composables/bolts'
import { splitFree, toD, type Scale } from '../composables/geometry'
import { toneColor } from '../composables/parts'
import { surgesOf, hotMap, type HotMap, type Surges } from '../composables/surge'
import { useGame, useGameEvent } from '../composables/useGame'
import { lineRatio } from '../sim/engine'
import { traceFeeds } from '../sim/feed'
import { heardBy } from '../sim/joints'
import { conducts } from '../sim/network'
import type { LayoutName, LineDef, LineId } from '../sim/types'

const props = defineProps<{ layout: LayoutName, scale: Scale, surges: Surges, hot: HotMap }>()
const { level, state, phase } = useGame()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { strike, clear } = createBolts(() => canvas.value)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const paths = computed(() => Object.fromEntries(level.lines.map((l) => {
  const { before, after } = splitFree(level, l, props.layout, props.scale, l.deviceAt?.[props.layout])
  return [l.id, [toD(before, 1, 1), toD(after, 1, 1)] as const]
})))

/** The canvas needs the value behind a CSS variable */
const paint = (css: string) => {
  const name = /^var\((.+)\)$/.exec(css)?.[1]
  return name ? getComputedStyle(canvas.value!).getPropertyValue(name).trim() || '#fff' : css
}

type Strike = Omit<BoltOptions, 'color'> & { reverse?: boolean, from?: number, to?: number }
function along(line: LineId, half: 0 | 1, color: string, options: Strike) {
  if (!canvas.value) return
  // Reduced motion keeps the light and drops the movement
  strike(paths.value[line]![half], { ...options, color: paint(color), ...calm() && { stray: 0, travel: 0, delay: 0, tail: Infinity, fade: 0.5, alpha: 0.5 } })
}

function run(surges: Surges, options: Strike = {}) {
  const feeds = traceFeeds(level, state.value).lines
  for (const [line, halves] of Object.entries(surges.lines)) {
    halves.forEach((s, half) => s && along(line, half as 0 | 1, toneColor(feeds[line]![half]), {
      delay: s.delay, travel: s.duration, reverse: s.reverse, stray: 5, width: 1.5, fade: 0.35, ...options,
    }))
  }
}

watch(() => props.surges, s => run(s), { flush: 'post' })

// What is left in a cable that goes dead flickers out
watch(() => props.hot, (now, before) => {
  if (phase.value === 'briefing' || !state.value.tick) return
  for (const l of level.lines) {
    for (const half of [0, 1] as const) {
      if (!before[l.id]![half] || now[l.id]![half]) continue
      const from = Math.random() * 0.6
      along(l.id, half, 'var(--pw-ink)', { from, to: from + 0.4, travel: 0.06, fade: 0.3, stray: 3, width: 1, alpha: 0.6 })
    }
  }
}, { flush: 'post' })

/** Halves of cables between a breaker that tripped and the fault it saw */
function faultPath(tripped: LineId, fault: string): [LineId, 0 | 1][] {
  const from = new Map<string, { line: LineId, node?: string }>([[fault, { line: '' }]])
  const queue = [fault]
  for (const id of queue) {
    for (const l of level.lines) {
      if (l.from !== id && l.to !== id) continue
      const other = l.from === id ? l.to : l.from
      if (l.id === tripped) {
        const path: [LineId, 0 | 1][] = [[l.id, l.from === id ? 0 : 1]]
        for (let step = from.get(id)!; step.node; step = from.get(step.node)!) path.push([step.line, 0], [step.line, 1])
        return path
      }
      // Two fuses that melt in one flash were both still carrying it
      if (from.has(other) || !(conducts(level, state.value, l.id) || state.value.devices[l.id]?.blown)) continue
      from.set(other, { line: l.id, node: id })
      queue.push(other)
    }
  }
  return []
}

let fault: string | undefined
useGameEvent((e) => {
  if (e.type === 'short') {
    // An unopened box keeps its secret
    fault = state.value.boxes[e.node]?.inspected === false ? undefined : e.node
  }
  if ((e.type === 'trip' || e.type === 'blow') && e.cause === 'short') {
    const path = fault ? faultPath(e.line, fault) : []
    for (const [line, half] of path.length ? path : [[e.line, 0], [e.line, 1]] as [LineId, 0 | 1][])
      along(line, half, 'var(--ui-error)', { travel: 0.05, fade: 0.65, stray: 9, width: 2.2 })
  }
  if (e.type === 'burnt') for (const half of [0, 1] as const) along(e.line, half, 'var(--ui-warning)', { travel: 0.08, fade: 0.7, stray: 8, width: 2 })
  if (e.type === 'won') run(surgesOf(level, props.layout, props.scale, {}, hotMap(state.value)), { stray: 6, width: 1.8, fade: 0.5 })
})

/** Middle between the two ends of a cable, -1 to 1 */
const panOf = (l: LineDef) => {
  const x = (id: string) => level.nodes.find(n => n.id === id)!.at[props.layout][0]
  return ((x(l.from) + x(l.to)) / level.size[props.layout][0] - 1) * 0.7
}

// Loaded cables crackle: more load, more often. Above the limit it does not stop
let timer: ReturnType<typeof setTimeout> | undefined
function crackle() {
  timer = setTimeout(crackle, 130 + Math.random() * 120)
  if (phase.value !== 'running' || document.hidden) return
  const feeds = traceFeeds(level, state.value).lines
  // An arc is heard all along its feeder, so the lightning does not tell where it is either
  const noisy = new Set(level.lines.flatMap(l => state.value.devices[l.id]?.arc ? [...heardBy(level, state.value, l.id).lines] : []))
  for (const l of level.lines) {
    const { flow } = state.value.lines[l.id]!
    if (Math.abs(flow) < 0.5) continue
    const ratio = lineRatio(level, state.value, l.id)
    const over = ratio > 1.000001 || noisy.has(l.id)
    if (Math.random() > (over ? (noisy.has(l.id) ? 0.4 : 0.75) : 0.015 + 0.075 * ratio ** 2)) continue
    const half = Math.random() < 0.5 ? 0 : 1
    play('snap', { force: over ? 0.7 : 0.2 + 0.2 * ratio, pan: panOf(l) })
    if (calm()) continue
    along(l.id, half, over ? 'var(--ui-warning)' : toneColor(feeds[l.id]![half]), {
      reverse: flow < 0, tail: over ? 90 : 55, travel: 0.22 + Math.random() * 0.16, fade: 0.14, stray: over ? 7 : 4, width: over ? 1.4 : 1, alpha: over ? 0.9 : 0.75,
    })
  }
}
onMounted(crackle)

watch(() => [props.layout, props.scale.ux, props.scale.uy], clear)
onBeforeUnmount(() => {
  clearTimeout(timer)
  clear()
})
</script>

<template>
  <canvas ref="canvas" class="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
</template>
