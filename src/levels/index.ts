import type { LevelDef } from '../sim/types'
import { byTheClock } from './by-the-clock'
import { coldStart } from './cold-start'
import { deepFreeze } from './deep-freeze'
import { eveningPeak } from './evening-peak'
import { firstLight } from './first-light'
import { firstToTrip } from './first-to-trip'
import { islandMode } from './island-mode'
import { looseContact } from './loose-contact'
import { nightProgram } from './night-program'
import { NIGHT_ID, nightShift } from './night-shift'
import { saltStorm } from './salt-storm'
import { shortSupply } from './short-supply'
import { arcs } from './training/arcs'
import { cooling } from './training/cooling'
import { dayPlan } from './training/day-plan'
import { flywheel } from './training/flywheel'
import { fuseOrder } from './training/fuse-order'
import { fuses } from './training/fuses'
import { junctions } from './training/junctions'
import { leaks } from './training/leaks'
import { motors } from './training/motors'
import { oneHose } from './training/one-hose'
import { openRing } from './training/open-ring'
import { overload } from './training/overload'
import { powerOn } from './training/power-on'
import { storage } from './training/storage'
import { timers } from './training/timers'
import { twoHands } from './two-hands'
import { wetFeet } from './wet-feet'

export const TRAINING = [powerOn, junctions, overload, fuses, leaks, dayPlan, storage, motors, timers, fuseOrder, cooling, arcs, oneHose, flywheel, openRing]
export const SHIFTS = [firstLight, shortSupply, wetFeet, twoHands, byTheClock, eveningPeak, coldStart, nightProgram, firstToTrip, deepFreeze, looseContact, saltStorm, islandMode, nightShift(1)]
/** In the order they are meant to be played */
export const LEVELS: LevelDef[] = [...TRAINING, ...SHIFTS]

/** Finds a level by its address; a night has its number behind it */
export function levelById(path: string): LevelDef | undefined {
  const [id, night] = path.split('/')
  if (night === undefined) return LEVELS.find(l => l.id === id)
  return id === NIGHT_ID && /^[1-9]\d{0,2}$/.test(night) ? nightShift(Number(night)) : undefined
}
export const pathOf = (level: LevelDef) => level.night ? `${level.id}/${level.night.number}` : level.id
export const numberOf = (level: LevelDef) => `${level.training ? 'Training' : 'Shift'} ${level.number}${level.night ? `, night ${level.night.number}` : ''}`
