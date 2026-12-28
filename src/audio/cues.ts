/** Every sound of the control room, made from scratch on an audio context */

export interface CueOptions {
  /** When to start, on the clock of the context */
  at: number
  /** 0–1 and up; how hard it hits */
  force: number
  /** Position in a row of equal sounds, which moves the pitch */
  step: number
}
type Recipe = (ctx: BaseAudioContext, out: AudioNode, o: CueOptions) => void

/** Major pentatonic, so any set of customers sounds in tune */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]
const note = (step: number) => SCALE[step % SCALE.length]!

const noises = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(ctx: BaseAudioContext) {
  let buffer = noises.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noises.set(ctx, buffer)
  }
  return buffer
}

function envelope(ctx: BaseAudioContext, out: AudioNode, at: number, gain: number, attack: number, length: number) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + length)
  g.connect(out)
  return g
}

interface Tone { at: number, freq: number, to?: number, length: number, gain: number, attack?: number, type?: OscillatorType, lowpass?: number }
function tone(ctx: BaseAudioContext, out: AudioNode, { at, freq, to, length, gain, attack = 0.003, type = 'sine', lowpass }: Tone) {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + attack + length)
  let target: AudioNode = envelope(ctx, out, at, gain, attack, length)
  if (lowpass) {
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = lowpass
    filter.connect(target)
    target = filter
  }
  osc.connect(target)
  osc.start(at)
  osc.stop(at + attack + length + 0.02)
}

interface Hiss { at: number, freq: number, to?: number, q?: number, length: number, gain: number, attack?: number, type?: BiquadFilterType }
function hiss(ctx: BaseAudioContext, out: AudioNode, { at, freq, to, q = 0.8, length, gain, attack = 0.001, type = 'bandpass' }: Hiss) {
  const source = ctx.createBufferSource()
  source.buffer = noise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, at)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, at + attack + length)
  source.connect(filter).connect(envelope(ctx, out, at, gain, attack, length))
  source.start(at, Math.random())
  source.stop(at + attack + length + 0.02)
}

/** Separate snaps rather than a steady hiss, thinning out towards the end */
function crackle(ctx: BaseAudioContext, out: AudioNode, at: number, length: number, rate: number, gain: number) {
  const count = Math.max(1, Math.round(length * rate))
  for (let i = 0; i < count; i++) {
    const t = (i ? Math.random() ** 1.6 : 0) * length
    hiss(ctx, out, { at: at + t, freq: 1800 + Math.random() * 4200, q: 1.6, length: 0.006 + Math.random() * 0.014, gain: gain * (0.35 + Math.random() * 0.65) * (1 - 0.7 * t / length) })
  }
}

const click = (ctx: BaseAudioContext, out: AudioNode, at: number, gain: number, freq = 2600) => {
  hiss(ctx, out, { at, freq, q: 1.4, length: 0.014, gain })
  tone(ctx, out, { at, freq: freq / 13, to: freq / 20, length: 0.035, gain: gain * 0.5 })
}

/** A heavy contact falling into place */
const thunk = (ctx: BaseAudioContext, out: AudioNode, at: number, gain: number) => {
  tone(ctx, out, { at, freq: 210, to: 85, length: 0.1, gain })
  hiss(ctx, out, { at, freq: 900, length: 0.03, gain: gain * 0.8, type: 'lowpass' })
  click(ctx, out, at + 0.012, gain * 0.5, 1900)
}

const bell = (ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, gain: number, length = 0.5) => {
  tone(ctx, out, { at, freq, length, gain })
  tone(ctx, out, { at, freq: freq * 2.01, length: length * 0.5, gain: gain * 0.28 })
}

const beep = (ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, gain: number) =>
  tone(ctx, out, { at, freq, length: 0.11, attack: 0.008, gain, type: 'triangle' })

export const CUES = {
  'switch-on': (c, o, { at }) => { click(c, o, at, 0.22, 2200); click(c, o, at + 0.045, 0.3, 2900) },
  'switch-off': (c, o, { at }) => { click(c, o, at, 0.26, 2300); click(c, o, at + 0.05, 0.16, 1700) },
  'breaker-on': (c, o, { at }) => { click(c, o, at, 0.16); thunk(c, o, at + 0.03, 0.42) },
  'breaker-off': (c, o, { at }) => { thunk(c, o, at, 0.3); click(c, o, at + 0.06, 0.12, 1700) },
  'turn': (c, o, { at }) => {
    for (const [i, t] of [0, 0.07, 0.13].entries()) click(c, o, at + t, 0.1 + i * 0.02, 2000 + i * 200)
    click(c, o, at + 0.2, 0.26, 2600)
  },
  'fuse-in': (c, o, { at }) => {
    hiss(c, o, { at, freq: 1500, to: 3200, length: 0.07, attack: 0.03, gain: 0.16 })
    click(c, o, at + 0.09, 0.3, 2500)
  },
  'fuse-out': (c, o, { at }) => {
    click(c, o, at, 0.3, 2000)
    hiss(c, o, { at: at + 0.02, freq: 3000, to: 1300, length: 0.09, gain: 0.18 })
  },
  'refused': (c, o, { at }) => {
    for (const t of [0, 0.11]) tone(c, o, { at: at + t, freq: 156, length: 0.07, attack: 0.006, gain: 0.16, type: 'square', lowpass: 700 })
  },
  /** Current rushing into cables that were dead */
  'surge': (c, o, { at, force }) => {
    tone(c, o, { at, freq: 70, to: 200, length: 0.4, attack: 0.05, gain: 0.12 * force, type: 'sawtooth', lowpass: 1300 })
    hiss(c, o, { at, freq: 500, to: 4200, length: 0.32, attack: 0.05, gain: 0.1 * force })
    crackle(c, o, at, 0.45, 60, 0.4 * force)
  },
  /** Contacts parting under load */
  'arc': (c, o, { at, force }) => {
    tone(c, o, { at, freq: 100, length: 0.14, gain: 0.12 * force, type: 'sawtooth', lowpass: 2400 })
    crackle(c, o, at, 0.22, 110, 0.4 * force)
  },
  /** A loose contact frying somewhere down the line */
  'arcing': (c, o, { at }) => {
    crackle(c, o, at, 0.7, 70, 0.4)
    tone(c, o, { at, freq: 100, length: 0.6, attack: 0.02, gain: 0.1, type: 'sawtooth', lowpass: 1800 })
  },
  /** One snap of a loaded cable */
  'snap': (c, o, { at, force }) => crackle(c, o, at, 0.05 + 0.05 * force, 50, 0.35 * force),
  'supplied': (c, o, { at, step }) => bell(c, o, at, note(step), 0.13),
  'lost-supply': (c, o, { at, step }) => tone(c, o, { at, freq: note(4 - step % 5) / 2, to: note(4 - step % 5) / 3, length: 0.3, gain: 0.13, type: 'triangle' }),
  'trip': (c, o, { at }) => {
    thunk(c, o, at, 0.6)
    tone(c, o, { at: at + 0.02, freq: 190, to: 42, length: 0.55, gain: 0.2, type: 'sawtooth', lowpass: 900 })
  },
  'blow': (c, o, { at }) => {
    hiss(c, o, { at, freq: 1300, to: 500, length: 0.07, gain: 0.7 })
    for (const [i, f] of [3150, 4210, 5380].entries()) tone(c, o, { at: at + 0.01 + i * 0.013, freq: f, length: 0.12, gain: 0.05 })
    crackle(c, o, at + 0.02, 0.25, 60, 0.35)
  },
  'short': (c, o, { at }) => {
    hiss(c, o, { at, freq: 5200, to: 240, length: 0.42, gain: 0.55, type: 'lowpass' })
    tone(c, o, { at, freq: 150, to: 38, length: 0.4, gain: 0.42 })
    crackle(c, o, at + 0.03, 0.6, 90, 0.55)
  },
  /** Wood breaking off and landing on a cable */
  'branch': (c, o, { at }) => {
    for (const [i, t] of [0, 0.05, 0.13].entries()) hiss(c, o, { at: at + t, freq: 1100 - i * 220, q: 2.2, length: 0.05, gain: 0.45 })
    hiss(c, o, { at: at + 0.12, freq: 3400, to: 900, length: 0.35, attack: 0.04, gain: 0.14 })
  },
  'warning': (c, o, { at }) => { for (const t of [0, 0.17]) beep(c, o, at + t, 740, 0.13) },
  'alarm': (c, o, { at }) => { for (const t of [0, 0.14, 0.28]) beep(c, o, at + t, 988, 0.16) },
  'burnt': (c, o, { at }) => {
    hiss(c, o, { at, freq: 2600, to: 500, length: 0.8, gain: 0.35 })
    tone(c, o, { at, freq: 120, to: 40, length: 0.5, gain: 0.4 })
    crackle(c, o, at, 0.9, 60, 0.5)
  },
  'drip': (c, o, { at }) => {
    for (const [t, f] of [[0, 820], [0.16, 980]] as const) tone(c, o, { at: at + t, freq: f, to: f * 1.9, length: 0.055, gain: 0.16 })
  },
  /** A sea breaking over the quay and running off */
  'wave': (c, o, { at }) => {
    hiss(c, o, { at, freq: 260, to: 1500, q: 0.5, length: 0.45, attack: 0.3, gain: 0.3 })
    hiss(c, o, { at: at + 0.35, freq: 2600, to: 500, q: 0.5, length: 1.1, attack: 0.04, gain: 0.34 })
    tone(c, o, { at: at + 0.33, freq: 90, to: 45, length: 0.3, gain: 0.25 })
  },
  /** Someone arrives at the quay, far away */
  'horn': (c, o, { at }) => {
    for (const [f, g] of [[174.61, 0.12], [220, 0.08]] as const) tone(c, o, { at, freq: f, length: 0.6, attack: 0.08, gain: g, type: 'sawtooth', lowpass: 900 })
  },
  'chime': (c, o, { at }) => { bell(c, o, at, 880, 0.12, 0.4); bell(c, o, at + 0.18, 698.46, 0.12, 0.6) },
  'tick': (c, o, { at }) => click(c, o, at, 0.16, 2400),
  /** Labouring up to speed */
  'motor': (c, o, { at }) => {
    tone(c, o, { at, freq: 38, to: 104, length: 2.4, attack: 0.15, gain: 0.2, type: 'sawtooth', lowpass: 520 })
    hiss(c, o, { at, freq: 240, to: 900, length: 2, attack: 0.4, gain: 0.08 })
  },
  /** Coolant let into a jacket */
  'valve': (c, o, { at }) => {
    click(c, o, at, 0.2, 1800)
    hiss(c, o, { at: at + 0.03, freq: 5200, to: 2600, q: 0.6, length: 0.5, attack: 0.06, gain: 0.1 })
  },
  /** Thin ice ticking as it grows */
  'frost': (c, o, { at }) => {
    for (const [t, f] of [[0, 4300], [0.09, 5200], [0.15, 3900], [0.27, 6100], [0.4, 4700]] as const) hiss(c, o, { at: at + t, freq: f, q: 9, length: 0.02, gain: 0.5 })
  },
  'freeze': (c, o, { at }) => {
    hiss(c, o, { at, freq: 2200, to: 7400, q: 3, length: 0.5, attack: 0.12, gain: 0.2 })
    crackle(c, o, at, 0.5, 40, 0.4)
    tone(c, o, { at: at + 0.42, freq: 260, to: 120, length: 0.14, gain: 0.3 })
  },
  /** The ice breaks and falls off */
  'thaw': (c, o, { at }) => {
    crackle(c, o, at, 0.3, 50, 0.4)
    for (const [i, f] of [2637, 3520, 3136, 4186, 3729].entries()) tone(c, o, { at: at + 0.3 + i * 0.05, freq: f, length: 0.22, gain: 0.05 })
  },
  'lid': (c, o, { at }) => {
    click(c, o, at, 0.3, 1500)
    hiss(c, o, { at: at + 0.03, freq: 700, to: 1500, length: 0.12, attack: 0.03, gain: 0.26 })
  },
  'good': (c, o, { at }) => { bell(c, o, at, note(2), 0.1, 0.35); bell(c, o, at + 0.1, note(4), 0.1, 0.5) },
  'repaired': (c, o, { at }) => {
    for (const t of [0, 0.06, 0.12]) click(c, o, at + t, 0.16, 2100)
    bell(c, o, at + 0.2, note(2), 0.1, 0.35)
    bell(c, o, at + 0.3, note(5), 0.1, 0.6)
  },
  'won': (c, o, { at }) => {
    tone(c, o, { at, freq: 130.81, length: 1.5, attack: 0.05, gain: 0.16, type: 'triangle' })
    for (const [i, s] of [0, 2, 3, 5].entries()) bell(c, o, at + i * 0.11, note(s), 0.13, 1.1)
  },
  'lost': (c, o, { at }) => {
    for (const [i, f] of [220, 174.61, 146.83].entries()) tone(c, o, { at: at + i * 0.22, freq: f, length: 0.7, attack: 0.02, gain: 0.17, type: 'triangle' })
  },
} satisfies Record<string, Recipe>

export type Cue = keyof typeof CUES

/** The mains: a soft hum that fills up with the load, and a rough edge once something carries too much */
export function createHum(ctx: BaseAudioContext, out: AudioNode) {
  const body = ctx.createGain()
  const edge = ctx.createGain()
  body.gain.value = edge.gain.value = 0
  body.connect(out)
  edge.connect(out)

  const tuned: OscillatorNode[] = []
  const run = (type: OscillatorType, freq: number, gain: number, into: AudioNode) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    g.gain.value = gain
    osc.connect(g).connect(into)
    osc.start()
    tuned.push(osc)
  }
  run('sine', 100, 0.6, body)
  run('sine', 100.35, 0.3, body)
  run('sine', 200, 0.32, body)
  run('sine', 300, 0.16, body)
  run('sine', 400, 0.06, body)

  const rough = ctx.createBiquadFilter()
  rough.type = 'bandpass'
  rough.frequency.value = 1500
  rough.Q.value = 0.9
  rough.connect(edge)
  run('sawtooth', 100, 0.9, rough)
  run('sawtooth', 108, 0.5, rough)

  /** Load and strain are 0–1; the pitch follows the frequency, four times as far so it can be heard */
  return (load: number, strain: number, speed = 1) => {
    for (const osc of tuned) osc.detune.setTargetAtTime(4800 * Math.log2(speed), ctx.currentTime, 0.1)
    body.gain.setTargetAtTime(load ? 0.018 + 0.05 * Math.min(1, load) : 0, ctx.currentTime, 0.12)
    edge.gain.setTargetAtTime(0.07 * Math.min(1, strain), ctx.currentTime, 0.15)
  }
}
