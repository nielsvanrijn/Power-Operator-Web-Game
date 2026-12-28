import { onBeforeUnmount, watchEffect } from 'vue'
import type { Cue } from '../audio/cues'
import { hum, play } from '../audio/player'
import { lineRatio } from '../sim/engine'
import { alone, NORMAL_HZ } from '../sim/frequency'
import type { Action, LevelDef, SimEvent } from '../sim/types'
import type { Game } from './useGame'

export const EVENT_CUES: Record<SimEvent['type'], Cue> = {
  'trip': 'trip',
  'blow': 'blow',
  'source-trip': 'trip',
  'strike': 'branch',
  'short': 'short',
  'smoke': 'warning',
  'fire': 'alarm',
  'burnt': 'burnt',
  'damp': 'drip',
  'wave': 'wave',
  'inspected': 'lid',
  'dry': 'good',
  'repaired': 'repaired',
  'arcing': 'arcing',
  'sound': 'good',
  'wasted': 'refused',
  'supplied': 'supplied',
  'lost-supply': 'lost-supply',
  'arrived': 'horn',
  'served': 'good',
  'crew-soon': 'chime',
  'crew-in': 'chime',
  'crew-out': 'good',
  'changed': 'tick',
  'timer': 'switch-on',
  'starting': 'motor',
  'full': 'good',
  'empty': 'lost-supply',
  'link-out': 'lost-supply',
  'link-back': 'surge',
  'strayed': 'warning',
  'steady': 'good',
  'icing': 'frost',
  'frozen': 'freeze',
  'thawed': 'thaw',
  'won': 'won',
  'lost': 'lost',
}

/** What the hand hears, before the grid answers; the rest follows from the events */
export function actionCue(level: LevelDef, action: Action, closed: boolean): Cue | undefined {
  switch (action.type) {
    case 'toggle': {
      const kind = level.lines.find(l => l.id === action.line)?.device?.kind === 'breaker' ? 'breaker' : 'switch'
      return `${kind}-${closed ? 'on' : 'off'}`
    }
    case 'select': return 'turn'
    case 'fuse': return action.rating === null ? 'fuse-out' : 'fuse-in'
    case 'reset-source': return 'breaker-on'
    case 'mode': return 'turn'
    case 'cool':
    case 'hose': return 'valve'
    case 'test': return action.on ? 'switch-on' : 'switch-off'
    case 'program': return 'tick'
    default: return undefined
  }
}

/** Where a part sits on the screen, -1 to 1, a little towards the middle */
function panOf(id: string) {
  const r = document.querySelector(`[data-part="${id}"]`)?.getBoundingClientRect()
  return r ? ((r.left + r.width / 2) / innerWidth * 2 - 1) * 0.7 : 0
}

/** Lets a level be heard: the hand, the grid's answer, and the hum of the load */
export function useSound(game: Game) {
  const { level, state, phase } = game
  const capacity = level.nodes.reduce((n, s) => n + (s.kind === 'source' ? s.capacity : 0), 0)
  const output = () => {
    const { sources, feeds } = state.value
    const own = alone(level, state.value) ? Object.values(feeds).reduce((n, amps) => n + Math.max(0, amps), 0) : 0
    return Object.values(sources).reduce((n, s) => n + s.output, own)
  }
  let before = output()
  let heard = 0
  let row = 0

  const offs = [
    game.onAction((action, ok) => {
      const pan = 'line' in action ? panOf(action.line) : panOf(action.node)
      if (!ok) return play('refused', { pan })
      // A breaker that trips straight away was still closed by hand first
      const device = 'line' in action ? state.value.devices[action.line] : undefined
      const cue = actionCue(level, action, !!device && (device.closed || device.tripped))
      if (cue) play(cue, { pan })
      const change = output() - before
      const force = 0.5 + 0.5 * Math.min(1, Math.abs(change) / capacity * 2)
      if (change > 1) play('surge', { pan, force, delay: 0.04 })
      else if (change < -1 && cue !== 'turn') play('arc', { pan, force })
    }),
    game.on((e) => {
      // Customers that change together are heard one after another
      if (performance.now() - heard > 50) row = 0
      heard = performance.now()
      const step = e.type === 'supplied' || e.type === 'lost-supply' ? row++ : 0
      const id = 'line' in e ? e.line : 'node' in e ? e.node : 'part' in e ? e.part : undefined
      // Where a hidden leak shorts stays for the player to find out
      const secret = e.type === 'short' && state.value.boxes[e.node]?.inspected === false
      const delay = e.type === 'won' || e.type === 'lost' ? 0.35 : e.type === 'supplied' ? 0.12 + step * 0.08 : step * 0.07
      play(EVENT_CUES[e.type], { step, delay, pan: id && !secret ? panOf(id) : 0 })
    }),
  ]

  watchEffect(() => {
    before = output()
    const on = phase.value === 'running' || phase.value === 'paused'
    const quiet = phase.value === 'paused' ? 0.35 : 1
    const worst = Math.max(0, ...level.lines.map(l => lineRatio(level, state.value, l.id)))
    hum(on ? quiet * before / capacity : 0, on && worst > 1.000001 ? quiet * Math.min(1, 0.35 + worst - 1) : 0, state.value.hz / NORMAL_HZ)
  })

  onBeforeUnmount(() => {
    offs.forEach(off => off())
    hum(0, 0)
  })
}
