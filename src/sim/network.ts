import { demandOf, isOut, minuteOf, valueAt, within } from './clock'
import type { LevelDef, LineId, NodeDef, NodeId, SimState } from './types'

/** Driving potential of a short; far above anything loads can cause */
const FAULT_POTENTIAL = 4000
const LINE_ADMITTANCE = 4
const SOURCE_ADMITTANCE = 40
const EARTH_ADMITTANCE = 10

export interface Flows {
  lines: Record<LineId, number>
  sources: Record<NodeId, number>
  /** What renewables, stores and a flywheel feed in; negative while they take */
  feeds: Record<NodeId, number>
  live: Set<NodeId>
  /** Whether a source leads the island of the flywheel */
  led: boolean
  /** Nodes that are shorted to earth and energised */
  shorted: Set<NodeId>
}

/** Whether current can pass the line, looking at its device and at the junctions on both ends */
export function conducts(level: LevelDef, state: SimState, id: LineId): boolean {
  const line = level.lines.find(l => l.id === id)!
  return passes(state, id) && joined(level, state, id, line.from) && joined(level, state, id, line.to)
}

/** Whether the cable and its device themselves let current through */
export function passes(state: SimState, id: LineId): boolean {
  if (state.lines[id]!.burnt) return false
  const device = state.devices[id]
  return !device || (device.closed && !device.tripped && !device.blown)
}

/** Whether the node at one end is connected to the cable; a junction only joins the port it points at */
export function joined(level: LevelDef, state: SimState, id: LineId, end: NodeId): boolean {
  const node = level.nodes.find(n => n.id === end)!
  return node.kind !== 'selector' || node.common === id || node.ports[state.selectors[end]!] === id
}

/** Water level at which a live box flashes over */
export const SHORT_AT = 0.6

function isEarthed(level: LevelDef, state: SimState, id: NodeId) {
  if (state.struck.includes(id)) return true
  const node = level.nodes.find(n => n.id === id)!
  return (node.kind === 'earth' && (!node.during || within(node.during, minuteOf(level, state)))) || (node.kind === 'box' && state.boxes[id]!.water >= SHORT_AT)
}

/** Steady-state currents: a linear network with loads as fixed draws and shorts as ties to earth */
export function solve(level: LevelDef, state: SimState): Flows {
  const open = level.lines.filter(l => conducts(level, state, l.id))
  const neighbours = new Map<NodeId, NodeId[]>(level.nodes.map(n => [n.id, []]))
  for (const l of open) {
    neighbours.get(l.from)!.push(l.to)
    neighbours.get(l.to)!.push(l.from)
  }

  const live = new Set<NodeId>()
  const drawn: Record<NodeId, number> = {}
  const feeds: Record<NodeId, number> = {}
  const minute = minuteOf(level, state)
  const gives = (n: NodeDef) => n.kind === 'source' && !state.sources[n.id]!.tripped && !isOut(n, minute)
  /** Sources, and the flywheel of every island without one: they take up whatever the rest leaves */
  const slack = new Set<NodeId>()
  for (const source of [...level.nodes.filter(gives), ...level.nodes.filter(n => n.kind === 'flywheel')]) {
    if (gives(source)) slack.add(source.id)
    if (live.has(source.id)) continue
    slack.add(source.id)
    const island: NodeId[] = []
    const queue = [source.id]
    while (queue.length) {
      const id = queue.pop()!
      if (live.has(id)) continue
      live.add(id)
      island.push(id)
      queue.push(...neighbours.get(id)!)
    }
    balance(level, state, island, drawn, feeds, source.kind === 'flywheel')
  }

  const nodes = level.nodes.filter(n => live.has(n.id))
  const index = new Map(nodes.map((n, i) => [n.id, i]))
  const shorted = new Set(nodes.filter(n => isEarthed(level, state, n.id)).map(n => n.id))
  const size = nodes.length
  const a = Array.from({ length: size }, () => new Float64Array(size + 1))
  for (const l of open) {
    const i = index.get(l.from)
    const j = index.get(l.to)
    if (i === undefined || j === undefined) continue
    a[i]![i]! += LINE_ADMITTANCE
    a[j]![j]! += LINE_ADMITTANCE
    a[i]![j]! -= LINE_ADMITTANCE
    a[j]![i]! -= LINE_ADMITTANCE
  }
  nodes.forEach((n, i) => {
    if (slack.has(n.id)) a[i]![i]! += SOURCE_ADMITTANCE
    a[i]![size]! += (feeds[n.id] ?? 0) - (drawn[n.id] ?? 0)
    if (shorted.has(n.id)) {
      a[i]![i]! += EARTH_ADMITTANCE
      a[i]![size]! -= EARTH_ADMITTANCE * FAULT_POTENTIAL
    }
  })
  const potential = eliminate(a)
  const at = (id: NodeId) => potential[index.get(id)!]!
  const given = (id: NodeId) => slack.has(id) ? tidy(-SOURCE_ADMITTANCE * at(id)) : 0
  for (const n of level.nodes) if (n.kind === 'flywheel') feeds[n.id] = given(n.id)

  return {
    lines: Object.fromEntries(level.lines.map((l) => {
      const flows = open.includes(l) && live.has(l.from)
      return [l.id, flows ? tidy(LINE_ADMITTANCE * (at(l.from) - at(l.to))) : 0]
    })),
    sources: Object.fromEntries(level.nodes.filter(n => n.kind === 'source').map(n => [n.id, given(n.id)])),
    feeds: Object.fromEntries(Object.entries(feeds).map(([id, v]) => [id, tidy(v)])),
    live,
    led: !level.nodes.some(n => n.kind === 'flywheel' && slack.has(n.id)),
    shorted,
  }
}

/** What an island draws, and what is fed into it besides its sources. Only a flywheel takes more than is used */
function balance(level: LevelDef, state: SimState, island: NodeId[], drawn: Record<NodeId, number>, feeds: Record<NodeId, number>, wheel: boolean) {
  let demand = 0
  let offered = 0
  for (const n of level.nodes) {
    if (!island.includes(n.id)) continue
    if (n.kind === 'load') demand += drawn[n.id] = demandOf(level, state, n)
    if (n.kind === 'renewable') offered += feeds[n.id] = valueAt(n.profile, minuteOf(level, state))
    if (n.kind === 'store') {
      const { mode, charge } = state.stores[n.id]!
      feeds[n.id] = mode === 'charge' && charge < n.capacity ? -n.charging : mode === 'supply' && charge > 0 ? n.supply : 0
      if (feeds[n.id]! < 0) demand -= feeds[n.id]!
      else offered += feeds[n.id]!
    }
    if (n.kind === 'chiller' && state.stores[n.id]!.mode === 'charge') {
      feeds[n.id] = -n.charging
      demand += n.charging
    }
  }
  if (wheel || offered <= demand) return
  for (const id of island) if (feeds[id]! > 0) feeds[id]! *= demand / offered
}

/** Drops floating-point dust, so equal situations compare equal */
const tidy = (v: number) => Math.round(v * 1e4) / 1e4 || 0

/** Gaussian elimination with partial pivoting on an augmented matrix */
function eliminate(a: Float64Array[]): number[] {
  const n = a.length
  for (let c = 0; c < n; c++) {
    let pivot = c
    for (let r = c + 1; r < n; r++)
      if (Math.abs(a[r]![c]!) > Math.abs(a[pivot]![c]!)) pivot = r
    ;[a[c], a[pivot]] = [a[pivot]!, a[c]!]
    for (let r = c + 1; r < n; r++) {
      const k = a[r]![c]! / a[c]![c]!
      if (k) for (let i = c; i <= n; i++) a[r]![i]! -= k * a[c]![i]!
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let sum = a[r]![n]!
    for (let c = r + 1; c < n; c++) sum -= a[r]![c]! * x[c]!
    x[r] = sum / a[r]![r]!
  }
  return x
}
