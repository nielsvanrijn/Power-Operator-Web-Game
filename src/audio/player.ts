import { watch } from 'vue'
import { progress } from '../composables/progress'
import { createHum, CUES, type Cue, type CueOptions } from './cues'

interface Desk { born: number, ctx: AudioContext, master: GainNode, hum: ReturnType<typeof createHum> }
let desk: Desk | undefined
let wanted: [load: number, strain: number, speed: number] = [0, 0, 1]
const last = new Map<string, number>()

const VOLUME = 0.8

/** Browsers only allow sound after the first press, so this runs on each of them */
export function unlockSound() {
  if (!progress.sound || typeof AudioContext === 'undefined') return
  if (!desk) {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = VOLUME
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -14
    limit.ratio.value = 8
    limit.attack.value = 0.002
    master.connect(limit).connect(ctx.destination)
    desk = { born: performance.now(), ctx, master, hum: createHum(ctx, master) }
    desk.hum(...wanted)
  }
  if (desk.ctx.state !== 'running') void desk.ctx.resume()
}

export interface PlayOptions extends Partial<Omit<CueOptions, 'at'>> {
  /** -1 is left, 1 is right */
  pan?: number
  /** In seconds */
  delay?: number
}

export function play(cue: Cue, { force = 1, step = 0, pan = 0, delay = 0 }: PlayOptions = {}) {
  if (!desk || !progress.sound) return
  // A new context needs a moment to start; one that stays silent should not save up sounds
  if (desk.ctx.state !== 'running' && performance.now() - desk.born > 1000) return
  const { ctx, master } = desk
  const at = ctx.currentTime + 0.005 + delay
  // The same sound twice at the same moment only gets louder
  if (Math.abs(at - (last.get(cue) ?? -1)) < 0.03) return
  last.set(cue, at)
  const place = ctx.createStereoPanner()
  place.pan.value = Math.max(-1, Math.min(1, pan))
  place.connect(master)
  CUES[cue](ctx, place, { at, force, step })
  setTimeout(() => place.disconnect(), (delay + 4) * 1000)
}

/** `speed` is the frequency against its normal value */
export function hum(load: number, strain: number, speed = 1) {
  wanted = [load, strain, speed]
  desk?.hum(...wanted)
}

watch(() => progress.sound, (on) => {
  if (on) unlockSound()
  desk?.master.gain.setTargetAtTime(on ? VOLUME : 0, desk.ctx.currentTime, 0.03)
})
