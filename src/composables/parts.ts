import type { DeviceDef, LayoutName, NodeDef, Tone } from '../sim/types'

/** Sizes of the parts on the board in px; the ports sit on their edges */
export function nodeSize(node: NodeDef, layout: LayoutName): [number, number] {
  const tall = layout === 'tall'
  switch (node.kind) {
    case 'source': return tall ? [132, 48] : [106, 52]
    case 'bus': return [Math.max(32, node.label.length * 7 + 20), 28]
    case 'selector': return [48, 48]
    case 'load': return tall ? [98, 68] : [138, 48]
    case 'box': return tall ? [98, 64] : [126, 64]
    case 'joint': return tall ? [104, 46] : [112, 46]
    case 'earth': return tall ? [102, 44] : [126, 44]
    case 'renewable': return tall ? [94, 60] : [112, 52]
    case 'flywheel': return tall ? [98, 72] : [138, 66]
    case 'store':
    case 'chiller': return tall ? [98, 62] : [132, 52]
  }
}

export function deviceSize(kind: DeviceDef['kind']): [number, number] {
  return { breaker: [92, 46], switch: [90, 36], fuse: [88, 46], timer: [100, 46], cooler: [100, 46] }[kind] as [number, number]
}

export const METER_SIZE = [84, 29] as const

export const toneColor = (tone: Tone | undefined) => tone ? `var(--pw-${tone})` : 'var(--pw-ink)'
