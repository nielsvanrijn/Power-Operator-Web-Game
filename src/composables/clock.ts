/** 75.3 → 1:15 */
export function clock(seconds: number) {
  const s = Math.floor(seconds + 1e-6)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
