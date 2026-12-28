<script setup lang="ts">
import { computed } from 'vue'
import { timeOfDay } from '../composables/clock'
import { deviceSize } from '../composables/parts'
import { COOLING } from '../sim/cooling'
import type { Cooling, DeviceDef, DeviceState } from '../sim/types'

const props = defineProps<{ def: DeviceDef, device: DeviceState, load: number, live: boolean, oversized: boolean, color: string, over?: boolean, frozen?: boolean, cooling?: Cooling, limit?: number }>()

const size = computed(() => deviceSize(props.def.kind))
const rating = computed(() => props.def.kind === 'breaker' ? props.def.rating : props.device.rating)
const passing = computed(() => props.device.closed && !props.device.tripped && !props.device.blown && rating.value !== null)

/** Word under the label; tone only backs it up */
const status = computed<{ text: string, tone?: 'bad' | 'warn' }>(() => {
  const d = props.device
  if (d.arc) return { text: 'Hears arc', tone: 'bad' }
  if (props.def.kind === 'breaker') return d.tripped ? { text: 'Tripped', tone: 'bad' } : { text: `${rating.value} A` }
  if (d.blown) return { text: 'Blown', tone: 'bad' }
  if (d.rating === null) return { text: 'Empty' }
  return props.oversized ? { text: `${d.rating} A`, tone: 'warn' } : { text: `${d.rating} A` }
})
</script>

<template>
  <span
    class="part-card relative flex items-center gap-2"
    :class="def.kind === 'switch' ? 'rounded-full px-2.5' : 'px-2.5'"
    :style="{ width: `${size[0]}px`, height: `${size[1]}px` }"
    :data-tone="status.tone"
    :data-empty="(def.kind === 'fuse' && device.rating === null) || undefined"
  >
    <!-- Above the ice, which lies at z-10 -->
    <template v-if="def.kind === 'switch'">
      <svg class="contact relative z-20 h-3.5 w-6 shrink-0 overflow-visible" viewBox="0 0 24 14" aria-hidden="true" :style="{ '--c': live && device.closed ? color : undefined }">
        <path d="M4 9H20" class="contact-arm" :class="{ 'contact-open': !device.closed }" />
        <circle cx="4" cy="9" r="2.5" class="contact-end" />
        <circle cx="20" cy="9" r="2.5" class="contact-end" />
      </svg>
      <span class="relative z-20 min-w-0 flex-1 text-left leading-[13px]">
        <span class="block text-xs leading-[14px] font-medium text-highlighted">{{ def.label }}</span>
        <span v-if="frozen" class="block text-[11px] leading-[13px] font-medium text-highlighted">Frozen</span>
        <span v-else class="block text-[11px] leading-[13px]" :class="device.closed ? 'text-default' : 'text-muted'">{{ device.closed ? 'Closed' : 'Open' }}</span>
      </span>
    </template>

    <template v-else-if="def.kind === 'timer'">
      <svg class="dial size-5 shrink-0" viewBox="0 0 20 20" aria-hidden="true" :data-on="device.closed || undefined" :style="{ '--c': device.closed ? color : undefined }">
        <circle cx="10" cy="10" r="8.25" class="dial-ring" />
        <path d="M10 5.5V10l3 2" class="dial-hands" />
      </svg>
      <span class="min-w-0 flex-1 text-left whitespace-nowrap">
        <span class="block text-xs leading-[15px] font-medium text-highlighted">{{ def.label }}</span>
        <span class="block text-[11px] leading-[14px] tabular-nums" :class="device.closed ? 'text-default' : 'text-muted'">{{ device.closed ? `To ${timeOfDay(device.from! + def.minutes)}` : over ? 'Done' : `At ${timeOfDay(device.from!)}` }}</span>
      </span>
    </template>

    <template v-else-if="def.kind === 'cooler'">
      <UIcon name="i-lucide-snowflake" class="relative z-20 size-4 shrink-0" :style="{ color: cooling ? 'var(--pw-ice)' : 'var(--ui-text-dimmed)' }" />
      <span class="relative z-20 min-w-0 flex-1 text-left whitespace-nowrap">
        <span class="flex items-center gap-1.5 text-xs leading-[15px] font-medium text-highlighted">
          {{ def.label }}
          <span class="flex items-end gap-[2px]" aria-hidden="true"><span v-for="i in 2" :key="i" class="cool-step" :data-on="cooling! >= i || undefined" /></span>
        </span>
        <span class="block text-[11px] leading-[14px] tabular-nums" :class="cooling ? 'text-default' : 'text-muted'">{{ COOLING[cooling!].label }} · {{ limit }} A</span>
      </span>
    </template>

    <template v-else>
      <span v-if="def.kind === 'breaker'" class="toggle" :data-state="device.tripped ? 'tripped' : device.closed ? 'on' : 'off'" aria-hidden="true"><span /></span>
      <svg v-else class="cartridge h-6 w-3 shrink-0" viewBox="0 0 12 24" aria-hidden="true">
        <rect x="1" y="1" width="10" height="22" rx="3" class="cartridge-body" />
        <path v-if="device.blown" d="M6 5v4M6 15v4M4 10.5l4 3M8 10.5l-4 3" class="cartridge-wire" />
        <path v-else-if="device.rating !== null" d="M6 5c0 3.5 3 3.5 0 7s0 3.5 0 7" class="cartridge-wire" />
      </svg>
      <span class="min-w-0 flex-1 text-left">
        <span class="flex items-center gap-1 text-xs leading-[15px] font-medium text-highlighted">
          {{ def.label }}<UIcon v-if="def.kind === 'fuse'" name="i-lucide-chevron-down" class="ml-auto size-3 text-dimmed" />
        </span>
        <span class="chip-status flex items-center gap-1 text-[11px] leading-[14px] whitespace-nowrap tabular-nums">{{ status.text }}<UIcon v-if="oversized" name="i-lucide-triangle-alert" class="size-3" /></span>
      </span>
      <span class="track absolute inset-x-2.5 bottom-1 h-[2px]" aria-hidden="true">
        <span :style="{ '--c': color, 'width': `${passing && rating ? Math.min(1, load / rating) * 100 : 0}%` }" />
      </span>
      <!-- The guard that stepped in, as a shield on the corner -->
      <span v-if="device.tripped || device.blown" class="shield absolute -top-2 -right-2 grid size-[22px] place-items-center rounded-[7px]" aria-hidden="true">
        <svg class="size-3.5" viewBox="0 0 16 16">
          <path d="M8 1.4 13.2 3.3v4.3c0 3.2-2.2 5.6-5.2 6.9-3-1.3-5.2-3.7-5.2-6.9V3.3Z" fill="currentColor" />
          <path d="m6.2 6.1 3.6 3.6m0-3.6-3.6 3.6" stroke="var(--pw-card)" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </span>
    </template>
  </span>
</template>

<style>
.chip-status { color: var(--ui-text-muted); }
[data-tone="bad"] > * > .chip-status { color: var(--ui-error); font-weight: 500; }
[data-tone="warn"] > * > .chip-status { color: var(--ui-warning); font-weight: 500; }

/* Up is on, down is off, a trip leaves the toggle halfway */
.toggle {
  position: relative;
  flex-shrink: 0;
  width: 16px;
  height: 28px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.16);
  transition: background-color 180ms ease;
}
.toggle > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.35);
  translate: 0 12px;
  transition: translate 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.toggle[data-state="on"] { background: var(--ui-success); }
.toggle[data-state="on"] > span { translate: 0 0; }
.toggle[data-state="tripped"] { background: repeating-linear-gradient(135deg, var(--ui-error) 0 3px, #5b2a2c 3px 6px); }
.toggle[data-state="tripped"] > span { translate: 0 6px; }

.contact { --c: var(--ui-text-muted); }
.contact-arm {
  fill: none;
  stroke: var(--c);
  stroke-width: 2;
  stroke-linecap: round;
  transform-origin: 4px 9px;
  transition: rotate 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.contact-open { rotate: -32deg; }
.contact-end { fill: var(--pw-box); stroke: var(--c); stroke-width: 1.5; }

.dial { --c: var(--ui-text-muted); }
.dial-ring { fill: rgb(255 255 255 / 0.05); stroke: var(--c); stroke-width: 1.5; }
.dial[data-on] .dial-ring { fill: color-mix(in srgb, var(--c) 25%, transparent); }
.dial-hands { fill: none; stroke: #fff; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }

.cool-step { width: 3px; height: 9px; border-radius: 1.5px; background: rgb(255 255 255 / 0.2); transition: background-color 180ms ease; }
.cool-step:first-child { height: 6px; }
.cool-step[data-on] { background: var(--pw-ice); }

.cartridge-body { fill: rgb(255 255 255 / 0.07); stroke: rgb(255 255 255 / 0.4); }
.cartridge-wire { fill: none; stroke: #fff; stroke-width: 1.5; stroke-linecap: round; }
[data-empty] .cartridge-body { fill: none; stroke-dasharray: 3 2.5; }

.shield {
  color: var(--ui-error);
  background: var(--pw-card);
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ui-error) 45%, transparent), 0 2px 6px -2px color-mix(in srgb, var(--ui-error) 40%, transparent);
}
</style>
