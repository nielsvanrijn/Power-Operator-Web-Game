import { conducts, joined, passes, solve, SHORT_AT, type Flows } from './network'
import type { Action, ActionResult, FuseNeed, LevelDef, LineId, LossReason, NodeId, Objective, SimState } from './types'

/** Seconds per step */
export const DT = 0.1

/** Protection opens at once from this multiple of its rating */
const INSTANT = 4
/** Seconds to open at √2 times the rating */
const FUSE_TIME = 3
const BREAKER_TIME = 4
const SOURCE_TIME = 6
const CABLE_WARMUP = 4
const CABLE_DAMAGE_TIME = 6
/** Share of damage from which a cable burns visibly */
export const FIRE_AT = 0.35

const LEAK_LIVE = 0.04
const LEAK_DEAD = 0.008
const PUMP = 0.08
/** A box can be repaired below this water level */
export const DRY_AT = 0.1
const SEEP = 0.05

const FUSE_TOLERANCE = 1e-6

export const timeOf = (state: SimState) => state.tick * DT

export function createState(level: LevelDef, seed = 0): SimState {
  const state: SimState = {
    tick: 0,
    seed,
    status: 'running',
    sources: {},
    selectors: {},
    loads: {},
    boxes: {},
    lines: {},
    devices: {},
    stock: [...(level.fuseStock ?? [])].sort((a, b) => a - b),
    stable: 0,
    trips: 0,
    events: [],
  }
  for (const n of level.nodes) {
    if (n.kind === 'source') state.sources[n.id] = { tripped: false, output: 0, heat: 0 }
    if (n.kind === 'selector') state.selectors[n.id] = n.initial
    if (n.kind === 'load') state.loads[n.id] = { supplied: false, battery: n.battery ?? 0 }
    if (n.kind === 'box') state.boxes[n.id] = { leaking: false, water: 0, live: false, isolated: false, inspected: false, repaired: false }
  }
  for (const l of level.lines) {
    state.lines[l.id] = { flow: 0, live: false, hot: [false, false], heat: 0, damage: 0, burnt: false }
    const d = l.device
    if (d) {
      const rating = d.kind === 'switch' ? null : d.rating
      state.devices[l.id] = { closed: d.kind === 'fuse' ? rating !== null : d.closed, tripped: false, rating, blown: false, heat: 0 }
    }
  }
  settle(level, state)
  state.events = []
  return state
}

export function apply(level: LevelDef, state: SimState, action: Action): ActionResult {
  if (state.status !== 'running') return { ok: false, reason: 'The shift is over.' }
  const result = perform(level, state, action)
  if (result.ok) {
    settle(level, state)
    checkFuses(level, state)
  }
  return result
}

function perform(level: LevelDef, state: SimState, action: Action): ActionResult {
  const no = (reason: string): ActionResult => ({ ok: false, reason })
  switch (action.type) {
    case 'toggle': {
      const device = state.devices[action.line]
      const kind = level.lines.find(l => l.id === action.line)?.device?.kind
      if (!device || kind === 'fuse') return no('Nothing to switch here.')
      if (device.tripped) device.tripped = false
      else device.closed = !device.closed
      return { ok: true }
    }
    case 'select': {
      const node = level.nodes.find(n => n.id === action.node)
      if (node?.kind !== 'selector' || !node.ports[action.position]) return no('No such position.')
      state.selectors[node.id] = action.position
      return { ok: true }
    }
    case 'fuse': {
      const device = state.devices[action.line]
      if (!device || level.lines.find(l => l.id === action.line)?.device?.kind !== 'fuse') return no('This is not a fuse holder.')
      const at = action.rating === null ? -1 : state.stock.indexOf(action.rating)
      if (action.rating !== null && at < 0) return no(`No ${action.rating} A fuse left.`)
      if (at >= 0) state.stock.splice(at, 1)
      if (device.rating !== null && !device.blown) state.stock.push(device.rating)
      state.stock.sort((a, b) => a - b)
      Object.assign(device, { rating: action.rating, closed: action.rating !== null, blown: false, heat: 0 })
      return { ok: true }
    }
    case 'inspect': {
      const box = state.boxes[action.node]
      if (!box) return no('Nothing to inspect.')
      if (box.live) return no('The box is live. Isolate it before opening the lid.')
      box.inspected = true
      state.events.push({ type: 'inspected', node: action.node })
      return { ok: true }
    }
    case 'repair': {
      const box = state.boxes[action.node]
      const refusal = repairBlocker(box)
      if (!box || refusal) return no(refusal ?? 'Nothing to repair.')
      box.leaking = false
      box.repaired = true
      state.events.push({ type: 'repaired', node: action.node })
      return { ok: true }
    }
    case 'reset-source': {
      const source = state.sources[action.node]
      if (!source?.tripped) return no('This source is running.')
      Object.assign(source, { tripped: false, heat: 0 })
      return { ok: true }
    }
  }
}

/** Why a box can't be repaired yet, in the order the operator has to solve it */
export function repairBlocker(box: SimState['boxes'][string] | undefined): string | undefined {
  if (!box?.inspected) return 'Inspect the box first.'
  if (!box.leaking) return 'This box is sound.'
  if (box.live || !box.isolated) return 'Open both sides first. A tripped breaker has to be switched fully off.'
  if (box.water > DRY_AT) return 'Still wet. Pump it dry first.'
  return undefined
}

/** Advances the simulation by one fixed step */
export function step(level: LevelDef, state: SimState): void {
  if (state.status !== 'running') return
  state.tick++
  leak(level, state)
  settle(level, state)
  heatUp(level, state)
  settle(level, state)
  drainBatteries(level, state)
  checkFuses(level, state)
  judge(level, state)
}

/** Works out the currents and lets protection clear every short, without time passing */
function settle(level: LevelDef, state: SimState) {
  let flows = solve(level, state)
  const reported = new Set<NodeId>()
  while (flows.shorted.size) {
    for (const node of flows.shorted) {
      if (!reported.has(node)) state.events.push({ type: 'short', node })
      reported.add(node)
    }
    const line = firstToOpen(level, state, flows)
    if (line) {
      openDevice(level, state, line, 'short')
    }
    else {
      const source = level.nodes.find(n => n.kind === 'source' && !state.sources[n.id]!.tripped && flows.sources[n.id]! > 0)
      if (!source) break
      tripSource(state, source.id)
    }
    flows = solve(level, state)
  }
  write(level, state, flows)
}

/** The protection that is furthest over its rating; among equals the one nearest the fault */
function firstToOpen(level: LevelDef, state: SimState, flows: Flows): LineId | undefined {
  const hops = new Map<NodeId, number>([...flows.shorted].map(id => [id, 0]))
  const queue = [...flows.shorted]
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const l of level.lines) {
      const other = l.from === id ? l.to : l.to === id ? l.from : undefined
      if (other === undefined || hops.has(other) || !conducts(level, state, l.id)) continue
      hops.set(other, hops.get(id)! + 1)
      queue.push(other)
    }
  }
  return level.lines
    .filter(l => state.devices[l.id]?.rating)
    .map(l => ({
      id: l.id,
      ratio: Math.abs(flows.lines[l.id]!) / state.devices[l.id]!.rating!,
      hops: Math.min(hops.get(l.from) ?? Infinity, hops.get(l.to) ?? Infinity),
    }))
    .filter(d => d.ratio >= INSTANT)
    .sort((a, b) => Math.abs(b.ratio - a.ratio) > 1e-3 ? b.ratio - a.ratio : a.hops - b.hops)[0]?.id
}

function openDevice(level: LevelDef, state: SimState, id: LineId, cause: 'overload' | 'short') {
  const device = state.devices[id]!
  device.closed = false
  device.heat = 0
  state.trips++
  if (level.lines.find(l => l.id === id)!.device!.kind === 'fuse') {
    device.blown = true
    state.events.push({ type: 'blow', line: id, cause })
  }
  else {
    device.tripped = true
    state.events.push({ type: 'trip', line: id, cause })
  }
}

function tripSource(state: SimState, id: NodeId) {
  state.sources[id]!.tripped = true
  state.trips++
  state.events.push({ type: 'source-trip', node: id })
}

function write(level: LevelDef, state: SimState, flows: Flows) {
  for (const l of level.lines) {
    const line = state.lines[l.id]!
    line.flow = flows.lines[l.id]!
    line.live = conducts(level, state, l.id) && flows.live.has(l.from)
    const from = flows.live.has(l.from) && joined(level, state, l.id, l.from)
    const to = flows.live.has(l.to) && joined(level, state, l.id, l.to)
    const through = passes(state, l.id)
    line.hot = [from || (through && to), to || (through && from)]
  }
  for (const n of level.nodes) {
    if (n.kind === 'source') state.sources[n.id]!.output = flows.sources[n.id]!
    if (n.kind === 'load') {
      const load = state.loads[n.id]!
      const supplied = flows.live.has(n.id)
      if (supplied !== load.supplied) state.events.push({ type: supplied ? 'supplied' : 'lost-supply', node: n.id })
      load.supplied = supplied
    }
    if (n.kind === 'box') {
      const box = state.boxes[n.id]!
      box.live = flows.live.has(n.id)
      box.isolated = level.lines.filter(l => l.from === n.id || l.to === n.id).every((l) => {
        const device = state.devices[l.id]
        return state.lines[l.id]!.burnt || (device && !device.closed && !device.tripped)
      })
    }
  }
}

function heatUp(level: LevelDef, state: SimState) {
  const memory = (heat: number, ratio: number, time: number) =>
    ratio > 1 + FUSE_TOLERANCE ? heat + (ratio ** 2 - 1) * DT / time : Math.max(0, heat - DT / 5)

  for (const l of level.lines) {
    const line = state.lines[l.id]!
    const device = state.devices[l.id]
    if (device?.rating && device.closed) {
      const fuse = l.device!.kind === 'fuse'
      device.heat = memory(device.heat, Math.abs(line.flow) / device.rating, fuse ? FUSE_TIME : BREAKER_TIME)
      if (device.heat >= 1) openDevice(level, state, l.id, 'overload')
    }
    const before = line.heat
    const onFire = line.damage > FIRE_AT
    line.heat += ((line.flow / l.capacity) ** 2 - line.heat) * DT / CABLE_WARMUP
    if (line.heat > 1) line.damage += (line.heat - 1) * DT / CABLE_DAMAGE_TIME
    if (before <= 1 && line.heat > 1) state.events.push({ type: 'smoke', line: l.id })
    if (!onFire && line.damage > FIRE_AT) state.events.push({ type: 'fire', line: l.id })
    if (line.damage >= 1 && !line.burnt) {
      line.burnt = true
      state.events.push({ type: 'burnt', line: l.id })
      lose(state, { kind: 'burnt', line: l.id })
    }
  }
  for (const n of level.nodes) {
    if (n.kind !== 'source') continue
    const source = state.sources[n.id]!
    source.heat = memory(source.heat, source.output / n.capacity, SOURCE_TIME)
    if (source.heat >= 1 && !source.tripped) tripSource(state, n.id)
  }
}

export const leakingBox = (level: LevelDef, seed: number) => level.leak?.boxes[seed % level.leak.boxes.length]

function leak(level: LevelDef, state: SimState) {
  if (!level.leak) return
  const id = leakingBox(level, state.seed)!
  if (state.tick === Math.round(level.leak.start / DT)) {
    state.boxes[id]!.leaking = true
    state.events.push({ type: 'damp' })
  }
  const pumping = level.nodes.some(n => n.kind === 'load' && n.pumps && state.loads[n.id]!.supplied)
  for (const [node, box] of Object.entries(state.boxes)) {
    const before = box.water
    if (box.leaking) box.water += (box.live ? LEAK_LIVE : LEAK_DEAD) * DT
    if (pumping && !box.live && box.water > SEEP) box.water = Math.max(SEEP, box.water - PUMP * DT)
    if (!box.leaking) box.water = Math.max(0, box.water - PUMP * DT)
    if (before > DRY_AT && box.water <= DRY_AT) state.events.push({ type: 'dry', node })
    if (box.water >= 1) lose(state, { kind: 'flood', box: node })
  }
}

function drainBatteries(level: LevelDef, state: SimState) {
  for (const n of level.nodes) {
    if (n.kind !== 'load' || !n.battery) continue
    const load = state.loads[n.id]!
    load.battery = load.supplied ? Math.min(n.battery, load.battery + DT / 2) : Math.max(0, load.battery - DT)
    if (load.battery < DT / 2) {
      load.battery = 0
      lose(state, { kind: 'battery', load: n.id })
    }
  }
}

/** Whether the ratings can cover every need, each fuse used once */
export function coversNeeds(ratings: number[], needs: FuseNeed[]): boolean {
  const open = [...needs].sort((a, b) => a.max - b.max)
  for (const rating of [...ratings].sort((a, b) => a - b)) {
    const i = open.findIndex(n => n.min <= rating && rating <= n.max)
    if (i >= 0) open.splice(i, 1)
  }
  return open.length === 0
}

function checkFuses(level: LevelDef, state: SimState) {
  if (!level.fuseNeeds) return
  const seated = level.lines.flatMap((l) => {
    const device = state.devices[l.id]
    return l.device?.kind === 'fuse' && device?.rating && !device.blown ? [device.rating] : []
  })
  if (!coversNeeds([...state.stock, ...seated], level.fuseNeeds)) lose(state, { kind: 'fuses' })
}

function lose(state: SimState, reason: LossReason) {
  if (state.status !== 'running') return
  state.status = 'lost'
  state.loss = reason
  state.events.push({ type: 'lost', reason })
}

export function objectiveMet(state: SimState, objective: Objective): boolean {
  switch (objective.kind) {
    case 'supply': return state.loads[objective.load]!.supplied
    case 'repair': return Object.values(state.boxes).some(b => b.repaired)
    case 'in-service': return Object.values(state.boxes).every(b => b.live && !b.leaking)
  }
}

/** Load of a line against the tighter of its cable and its protection */
export function lineRatio(level: LevelDef, state: SimState, id: LineId): number {
  const line = level.lines.find(l => l.id === id)!
  return Math.abs(state.lines[id]!.flow) / Math.min(line.capacity, state.devices[id]?.rating ?? Infinity)
}

export function overloaded(level: LevelDef, state: SimState): boolean {
  return level.lines.some(l => lineRatio(level, state, l.id) > 1 + FUSE_TOLERANCE || state.lines[l.id]!.heat > 1)
    || level.nodes.some(n => n.kind === 'source' && state.sources[n.id]!.output > n.capacity + FUSE_TOLERANCE)
}

/** A seated fuse that would let its cable burn */
export function oversized(level: LevelDef, state: SimState, id: LineId): boolean {
  const line = level.lines.find(l => l.id === id)!
  return line.device?.kind === 'fuse' && (state.devices[id]!.rating ?? 0) > line.capacity
}

export function inOrder(level: LevelDef, state: SimState): boolean {
  return level.objectives.every(o => objectiveMet(state, o))
    && !overloaded(level, state)
    && !level.lines.some(l => oversized(level, state, l.id))
}

function judge(level: LevelDef, state: SimState) {
  if (state.status !== 'running') return
  state.stable = inOrder(level, state) ? state.stable + DT : 0
  if (state.stable >= level.hold - DT / 2) {
    state.status = 'won'
    state.events.push({ type: 'won' })
  }
}

export interface Grade { lamps: 1 | 2 | 3, clean: boolean, fast: boolean }

export function grade(level: LevelDef, state: SimState): Grade {
  const clean = state.trips <= level.allowedTrips
  const fast = timeOf(state) <= level.par
  return { lamps: (1 + Number(clean) + Number(fast)) as Grade['lamps'], clean, fast }
}

export { SHORT_AT }
