import { reactive, watch } from 'vue'

export interface LevelRecord { lamps: number, time: number, attempts: number }
interface Saved { levels: Record<string, LevelRecord>, desk: boolean, relaxed: boolean, sound: boolean }

const KEY = 'power-operator:v1'

function load(): Saved {
  const empty: Saved = { levels: {}, desk: false, relaxed: false, sound: true }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>
    return { ...empty, ...saved, levels: { ...saved.levels } }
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

export function clearProgress() {
  progress.levels = {}
}
