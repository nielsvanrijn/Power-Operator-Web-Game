import { firstLight } from './first-light'
import { shortSupply } from './short-supply'
import { wetFeet } from './wet-feet'

export const LEVELS = [firstLight, shortSupply, wetFeet]
export const levelById = (id: string) => LEVELS.find(l => l.id === id)
