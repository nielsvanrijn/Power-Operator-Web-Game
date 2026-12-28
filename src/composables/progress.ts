import { reactive, watch } from 'vue'

export interface LevelRecord { lamps: number, time: number, attempts: number }
/** Which night the desk is on, and the best score per night */
interface Nights { night: number, scores: Record<number, number> }
interface Saved { levels: Record<string, LevelRecord>, nights: Nights, desk: boolean, relaxed: boolean, sound: boolean }

const KEY = 'power-operator:v1'

function load(): Saved {
  const empty: Saved = { levels: {}, nights: { night: 1, scores: {} }, desk: false, relaxed: false, sound: true }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>
    return { ...empty, ...saved, levels: { ...saved.levels }, nights: { ...empty.nights, ...saved.nights } }
  }
  catch {
    return empty
  }
}

export const progress = reactive(load())

watch(progress, () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress))
  }
  catch {
    // Private windows may refuse storage; the game works without it
  }
})

const recordOf = (id: string) => (progress.levels[id] ??= { lamps: 0, time: 0, attempts: 0 })

/** Counts an attempt and returns how many came before it */
export const startAttempt = (id: string) => recordOf(id).attempts++

export function saveWin(id: string, lamps: number, time: number) {
  const record = recordOf(id)
  record.time = record.lamps ? Math.min(record.time, time) : time
  record.lamps = Math.max(record.lamps, lamps)
}

/** Keeps the best score of a night and returns what it was before */
export function saveScore(night: number, score: number): number | undefined {
  const { scores } = progress.nights
  const before = scores[night]
  scores[night] = Math.max(before ?? 0, score)
  return before
}

export function clearProgress() {
  progress.levels = {}
  progress.nights = { night: 1, scores: {} }
}
