import type { LevelDef } from '../sim/types'
import { firstLight } from './first-light'
import { shortSupply } from './short-supply'
import { fuses } from './training/fuses'
import { junctions } from './training/junctions'
import { leaks } from './training/leaks'
import { overload } from './training/overload'
import { powerOn } from './training/power-on'
import { twoHands } from './two-hands'
import { wetFeet } from './wet-feet'

export const TRAINING = [powerOn, junctions, overload, fuses, leaks]
export const SHIFTS = [firstLight, shortSupply, wetFeet, twoHands]
/** In the order they are meant to be played */
export const LEVELS: LevelDef[] = [...TRAINING, ...SHIFTS]

export const levelById = (id: string) => LEVELS.find(l => l.id === id)
export const numberOf = (level: LevelDef) => `${level.training ? 'Training' : 'Shift'} ${level.number}`
