<script setup lang="ts">
import { useRafFn } from '@vueuse/core'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useGame } from '../composables/useGame'
import { numberOf } from '../levels'

const { level, lesson, stepAt, steps, selected, nextStep, endGuide } = useGame()

interface Box { x: number, y: number, w: number, h: number }
const SIDES = ['right', 'left', 'below', 'above'] as const
/** Along the side: centred, flush with either end, or almost past the middle to clear what is next to it */
const ALIGNS = ['centre', 'start', 'end', 'before', 'after'] as const
const GAP = 16
const EDGE = 10

/** Goals the grid reaches by itself */
const WATCH = new Set(['won', 'tripped', 'blown', 'charged', 'running', 'frozen', 'thawed', 'sound'])

const root = useTemplateRef<HTMLElement>('root')
const card = useTemplateRef<HTMLElement>('card')
const ring = ref<Box & { radius: string }>()
const spot = ref<{ x: number, y: number }>()

/** The part whose details hold the button this step asks for */
const subject = computed(() => {
  const goal = lesson.value?.until?.[0]
  return goal?.kind === 'fused' ? goal.line : goal?.kind === 'inspected' || goal?.kind === 'repaired' ? goal.node : undefined
})
/** Points at the part until its details are open, then at the details */
const opened = computed(() => !!subject.value && selected.value?.id === subject.value)
const target = computed(() => {
  const to = lesson.value?.target
  if (!to) return
  if (opened.value) return '[data-guide="details"]'
  if (subject.value) return `[data-part="${subject.value}"]`
  return 'part' in to ? `[data-part="${to.part}"]` : 'meter' in to ? `[data-meter="${to.meter}"]` : `[data-guide="${to.panel}"]`
})

const host = () => root.value?.parentElement
const find = () => target.value ? host()?.querySelector<HTMLElement>(target.value) : undefined

function boxOf(el: Element, origin: DOMRect): Box {
  const r = el.getBoundingClientRect()
  return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }
}
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

type Side = typeof SIDES[number]
type Align = typeof ALIGNS[number]
const along = (at: number, size: number, card: number, align: Align) => at + {
  centre: (size - card) / 2,
  start: 0,
  end: size - card,
  before: size / 2 - card + 28,
  after: size / 2 - 28,
}[align]

function beside(t: Box, w: number, h: number, side: Side, align: Align, room: DOMRect): Box {
  const x = side === 'right' ? t.x + t.w + GAP : side === 'left' ? t.x - GAP - w : along(t.x, t.w, w, align)
  const y = side === 'below' ? t.y + t.h + GAP : side === 'above' ? t.y - GAP - h : along(t.y, t.h, h, align)
  return { x: Math.max(EDGE, Math.min(room.width - w - EDGE, x)), y: Math.max(EDGE, Math.min(room.height - h - EDGE, y)), w, h }
}

let chosen: { key: string, side: Side, align: Align } | undefined

/** Follows the target; picks a new side only when the step or a size changes */
function place() {
  const el = find()
  const box = host()
  if (!el || !box || !card.value) {
    ring.value = spot.value = undefined
    return
  }
  const room = box.getBoundingClientRect()
  const t = boxOf(el, room)
  const [w, h] = [card.value.offsetWidth, card.value.offsetHeight]
  const key = [target.value, stepAt.value, w, h, t.w, t.h, room.width, room.height].map(v => typeof v === 'number' ? Math.round(v) : v).join()
  if (chosen?.key !== key) {
    const others = [...box.querySelectorAll('[data-part], [data-meter], [data-guide]')].filter(o => o !== el)
      .map(o => ({ box: boxOf(o, room), weight: o.matches('[data-guide]') ? 1 : 4 }))
    let best = Infinity
    // Below a panel that floats at the bottom of the screen there is nothing
    for (const side of getComputedStyle(el).position === 'sticky' ? ['above'] as const : SIDES) {
      for (const align of ALIGNS) {
        const c = beside(t, w, h, side, align, room)
        const cost = overlap(c, t) * 20 + others.reduce((sum, o) => sum + overlap(c, o.box) * o.weight, 0)
        if (cost >= best) continue
        best = cost
        chosen = { key, side, align }
      }
    }
  }
  const c = beside(t, w, h, chosen!.side, chosen!.align, room)
  if (spot.value?.x !== c.x || spot.value.y !== c.y) spot.value = { x: c.x, y: c.y }
  const r = ring.value
  if (!r || r.x !== t.x || r.y !== t.y || r.w !== t.w || r.h !== t.h) ring.value = { ...t, radius: getComputedStyle(el).borderRadius }
}
useRafFn(place)

/** Brings the target and the card on screen, clear of the details panel that floats over a small one */
function reveal(el: HTMLElement) {
  el.scrollIntoView({ block: 'nearest' })
  place()
  if (!card.value) return
  const panel = host()!.querySelector('[data-guide="details"]')!
  const floats = getComputedStyle(panel).position === 'sticky' && !panel.contains(el)
  const [a, b] = [el.getBoundingClientRect(), card.value.getBoundingClientRect()]
  const floor = floats ? Math.min(innerHeight, panel.getBoundingClientRect().top) : innerHeight
  const [top, bottom] = [Math.min(a.top, b.top) - 12, Math.max(a.bottom, b.bottom) + 12]
  const by = top < 0 || bottom - top > floor ? top : Math.max(0, bottom - floor)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (by) window.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' })
}

watch([target, stepAt], async () => {
  await nextTick()
  const el = find()
  if (!el || !lesson.value) return
  // A hidden card cannot take the focus, so place it first
  place()
  await nextTick()
  const focus = !lesson.value?.until
    ? card.value?.querySelector<HTMLElement>('[data-next]')
    : el.matches('[data-part]') ? el : el.querySelector<HTMLElement>('[data-actions] button:not(:disabled)')
  focus?.focus({ preventScroll: true })
  reveal(el)
}, { immediate: true, flush: 'post' })
</script>

<template>
  <div ref="root" class="pointer-events-none absolute inset-0 z-40 overflow-clip">
    <template v-if="lesson">
      <span v-if="ring" class="coach-ring" :style="{ left: `${ring.x}px`, top: `${ring.y}px`, width: `${ring.w}px`, height: `${ring.h}px`, '--r': ring.radius }" aria-hidden="true" />
      <section
        ref="card"
        class="coach panel pointer-events-auto absolute top-0 left-0 w-76 max-w-[calc(100%-20px)] px-4 pt-3 pb-3"
        :style="spot ? { transform: `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)` } : { visibility: 'hidden' }"
        aria-label="Guide"
      >
        <p class="flex items-center justify-between gap-3 text-xs text-muted">
          <span>{{ numberOf(level) }}</span>
          <span class="tabular-nums" :aria-label="`Step ${stepAt + 1} of ${steps.length}`">{{ stepAt + 1 }} / {{ steps.length }}</span>
        </p>
        <div aria-live="polite">
          <h2 class="mt-1 text-[15px] leading-6 font-medium text-highlighted">{{ lesson.title }}</h2>
          <p class="mt-0.5">{{ subject && !opened && 'panel' in lesson.target ? 'Press the marked part to open its details again.' : lesson.text }}</p>
        </div>
        <div class="mt-3 flex items-center justify-between gap-3">
          <UButton v-if="!lesson.until" data-next label="Next" trailing-icon="i-lucide-arrow-right" size="sm" color="neutral" @click="nextStep" />
          <span v-else class="pill coach-turn"><span class="pill-dot" />{{ WATCH.has(lesson.until[0]!.kind) ? 'Watch' : 'Your turn' }}</span>
          <UButton label="Skip guide" size="xs" color="neutral" variant="ghost" class="-mr-2" @click="endGuide" />
        </div>
      </section>
    </template>
  </div>
</template>

<style>
.coach {
  background: #26272b;
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.2), 0 12px 36px -6px rgb(0 0 0 / 0.75);
}
.pill.coach-turn { color: #a9c8ff; background: color-mix(in srgb, var(--ui-primary) 20%, transparent); }

.coach-ring { position: absolute; }
.coach-ring::before, .coach-ring::after {
  content: "";
  position: absolute;
  inset: -6px;
  border: 2px solid var(--ui-primary);
  border-radius: calc(var(--r, 14px) + 6px);
}
.coach-ring::after { animation: coach-ring 2s var(--pw-ease) infinite; }
@keyframes coach-ring {
  from { opacity: 0.7; }
  70%, to { inset: -16px; opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .coach-ring::after { display: none; }
}
</style>
