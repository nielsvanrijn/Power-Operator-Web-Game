import { describe, expect, it } from 'vitest'
import { CUES } from '../src/audio/cues'
import { actionCue, EVENT_CUES } from '../src/composables/useSound'
import { shortSupply } from '../src/levels/short-supply'
import { wetFeet } from '../src/levels/wet-feet'

describe('sound', () => {
  it('has a recipe for every event', () => {
    for (const cue of Object.values(EVENT_CUES)) expect(CUES).toHaveProperty(cue)
  })

  it('tells a breaker from a switch, and on from off', () => {
    expect(actionCue(wetFeet, { type: 'toggle', line: 'QA' }, false)).toBe('breaker-off')
    expect(actionCue(wetFeet, { type: 'toggle', line: 'S3' }, true)).toBe('switch-on')
  })

  it('tells fitting a fuse from pulling one', () => {
    expect(actionCue(shortSupply, { type: 'fuse', line: 'feeder-a', rating: 63 }, true)).toBe('fuse-in')
    expect(actionCue(shortSupply, { type: 'fuse', line: 'feeder-a', rating: null }, false)).toBe('fuse-out')
  })
})
