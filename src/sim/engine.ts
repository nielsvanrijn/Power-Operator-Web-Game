import { DT, demandOf, jobNow, minuteOf, rateOf, timeOf, valueAt, within } from './clock'
import { capacityOf, chillerOf, COOLING, coolingOn, isFrozen } from './cooling'
import { alone, COLLAPSE, flywheelOf, inBand, NORMAL_HZ, spin } from './frequency'
import { ARC_AFTER, ARCS_FROM, GUARD_TIME, heardBy, loadOf, TEST_TIME } from './joints'
import { conducts, joined, passes, solve, SHORT_AT, type Flows } from './network'
import { goalPoints, scoreOf } from './score'
import type { Action, ActionResult, ChillerDef, FuseNeed, LevelDef, LineDef, LineId, LoadDef, LossReason, NodeId, Objective, SimState, StoreDef } from './types'

export { DT, timeOf }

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

/** Seconds for a dead cable on full cooling to freeze the part beside it, about */
const ICE_TIME = 2
const THAW_TIME = 5
/** Share of ice from which it is reported */
const ICING_AT = 0.3

/** Seconds of warning before a crew arrives */
const CREW_NOTICE = 10

export function createState(level: LevelDef, seed = 0): SimState {
  const state: SimState = {
    tick: 0,
    seed,
    status: 'running',
    sources: {},
    selectors: {},
    loads: {},
    boxes: {},
    joints: {},
    clamps: level.loose?.clamps ?? 0,
    wasted: 0,
    stores: {},
    jackets: {},
    feeds: {},
    lines: {},
    devices: {},
    stock: [...(level.fuseStock ?? [])].sort((a, b) => a - b),
    struck: [],
    stable: 0,
    trips: 0,
    hz: NORMAL_HZ,
    strayed: 0,
    led: true,
    delivered: 0,
    repairs: 0,
    waited: 0,
    events: [],
  }
  for (const n of level.nodes) {
    if (n.kind === 'source') state.sources[n.id] = { tripped: false, output: 0, heat: 0 }
    if (n.kind === 'selector') state.selectors[n.id] = n.initial
    if (n.kind === 'load') state.loads[n.id] = { supplied: false, battery: n.battery ?? 0, served: (n.jobs ?? []).map(() => 0), starting: 0 }
    if (n.kind === 'store' || n.kind === 'chiller') state.stores[n.id] = { mode: 'rest', charge: n.initial }
    if (n.kind === 'box') state.boxes[n.id] = { leaking: false, water: 0, live: false, isolated: false, inspected: false, repaired: false }
    if (n.kind === 'joint') state.joints[n.id] = { loose: looseJoints(level, seed).includes(n.id), warm: 0, quiet: 0, sound: false, replaced: false, live: false, isolated: false }
  }
  for (const l of level.lines) {
    state.lines[l.id] = { flow: 0, live: false, hot: [false, false], heat: 0, damage: 0, burnt: false }
    const d = l.device
    if (d) {
      const rating = d.kind === 'breaker' || d.kind === 'fuse' ? d.rating : null
      const closed = d.kind === 'fuse' ? rating !== null : d.kind === 'timer' ? false : d.kind === 'cooler' || d.closed
      state.devices[l.id] = { closed, tripped: false, rating, blown: false, heat: 0, ...(d.kind === 'timer' && { from: d.from }) }
      if (d.kind === 'cooler') state.jackets[l.id] = { cooling: 0, ice: 0, frozen: false }
    }
  }
  runTimers(level, state)
  breakWaves(level, state)
  settle(level, state)
  state.events = []
  return state
}

export function apply(level: LevelDef, state: SimState, action: Action): ActionResult {
  if (state.status !== 'running') return { ok: false, reason: 'The shift is over.' }
  const result = perform(level, state, action)
  if (result.ok) {
    runTimers(level, state)
    settle(level, state)
    checkFuses(level, state)
  }
  return result
}

function perform(level: LevelDef, state: SimState, action: Action): ActionResult {
  const no = (reason: string): ActionResult => ({ ok: false, reason })
  const part = action.type === 'toggle' ? action.line : action.type === 'select' ? action.node : ''
  if (isFrozen(level, state, part)) return no('Frozen solid. Cool the cable less, and its load will thaw it.')
  switch (action.type) {
    case 'toggle': {
      const device = state.devices[action.line]
      const kind = level.lines.find(l => l.id === action.line)?.device?.kind
      if (!device || kind === 'fuse' || kind === 'cooler') return no('Nothing to switch here.')
      if (kind === 'timer') return no('This switch follows its clock. Move its start instead.')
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
      if (state.joints[action.node]) return replaceClamp(state, action.node)
      const box = state.boxes[action.node]
      const refusal = repairBlocker(level, state, action.node)
      if (!box || refusal) return no(refusal ?? 'Nothing to repair.')
      box.leaking = false
      box.repaired = true
      state.repairs++
      state.events.push({ type: 'repaired', node: action.node })
      return { ok: true }
    }
    case 'hose': {
      if (!state.boxes[action.node] || !level.nodes.some(n => n.kind === 'load' && n.hose)) return no('There is no hose to lay here.')
      state.hose = action.node
      return { ok: true }
    }
    case 'mode': {
      const store = state.stores[action.node]
      const node = level.nodes.find(n => n.id === action.node)
      if (!store) return no('This is not a battery bank.')
      if (node?.kind === 'chiller' && action.mode === 'supply') return no('A cold store gives no power.')
      if (node?.kind === 'store' && node.fuel && action.mode === 'charge') return no('A generator cannot store power.')
      store.mode = action.mode
      return { ok: true }
    }
    case 'test': {
      if (!level.nodes.some(n => n.id === action.node && n.kind === 'load' && n.bank)) return no('This is not a load bank.')
      state.loads[action.node]!.on = action.on
      return { ok: true }
    }
    case 'cool': {
      const jacket = state.jackets[action.line]
      if (!jacket) return no('There is no cooling here.')
      jacket.cooling = action.cooling
      return { ok: true }
    }
    case 'program': {
      const device = state.devices[action.line]
      const timer = level.lines.find(l => l.id === action.line)?.device
      if (!device || timer?.kind !== 'timer') return no('This is not a timer.')
      const now = minuteOf(level, state)
      if (device.from! <= now && state.tick > 0) return no(`${timer.label} has already started.`)
      if (action.from < timer.within[0] || action.from + timer.minutes > timer.within[1]) return no('That is outside the time the customer gave.')
      if (action.from < now) return no('That time has passed.')
      device.from = action.from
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
export function repairBlocker(level: LevelDef, state: SimState, node: NodeId): string | undefined {
  const box = state.boxes[node]
  if (!box?.inspected) return 'Inspect the box first.'
  if (!box.leaking) return 'This box is sound.'
  if (box.live || !box.isolated) return 'Open both sides first. A tripped breaker has to be switched fully off.'
  if (box.water > DRY_AT) {
    const pump = level.nodes.find(n => n.kind === 'load' && n.pumps)
    if (pump?.kind === 'load' && pump.hose && state.hose !== node) return 'Still wet. Lay the hose here first.'
    return pump && !state.loads[pump.id]!.supplied ? 'Still wet, and the pump station has no power.' : 'Still wet. The pump is working on it.'
  }
  return undefined
}

/** Whether this box is being pumped at the moment */
export const pumped = (level: LevelDef, state: SimState, node: NodeId) => !state.boxes[node]!.live
  && level.nodes.some(n => n.kind === 'load' && n.pumps && state.loads[n.id]!.supplied && (!n.hose || state.hose === node))

/** Why a joint can't get a new clamp yet */
export function clampBlocker(state: SimState, node: NodeId): string | undefined {
  const joint = state.joints[node]
  if (!joint || joint.replaced) return 'This clamp is new.'
  if (!state.clamps) return 'No clamps left.'
  if (joint.live || !joint.isolated) return 'Open both sides first. A tripped breaker has to be switched fully off.'
  return undefined
}

function replaceClamp(state: SimState, node: NodeId): ActionResult {
  const refusal = clampBlocker(state, node)
  if (refusal) return { ok: false, reason: refusal }
  const joint = state.joints[node]!
  state.clamps--
  if (!joint.loose) state.wasted++
  state.events.push({ type: joint.loose ? 'repaired' : 'wasted', node })
  Object.assign(joint, { loose: false, replaced: true, sound: true })
  if (state.clamps < Object.values(state.joints).filter(j => j.loose).length) lose(state, { kind: 'clamps' })
  return { ok: true }
}

/** Advances the simulation by one fixed step */
export function step(level: LevelDef, state: SimState): void {
  if (state.status !== 'running') return
  state.tick++
  announce(level, state)
  runTimers(level, state)
  strike(level, state)
  leak(level, state)
  settle(level, state)
  listen(level, state)
  heatUp(level, state)
  settle(level, state)
  drainBatteries(level, state)
  passTime(level, state, DT)
  checkFuses(level, state)
  judge(level, state)
}

/** What falls where in this run of the shift */
export function strikesOf(level: LevelDef, seed: number): { minute: number, node: NodeId }[] {
  const { at, orders } = level.storm ?? { at: [], orders: [[]] }
  return at.map((minute, i) => ({ minute, node: orders[seed % orders.length]![i]! }))
}

/** A branch shorts the cable for as long as it takes the first protection to open */
function strike(level: LevelDef, state: SimState) {
  const now = minuteOf(level, state)
  const before = now - DT * rateOf(level)
  state.struck = strikesOf(level, state.seed).filter(s => before < s.minute - 1e-6 && s.minute - 1e-6 <= now).map(s => s.node)
  if (!state.struck.length) return
  for (const node of state.struck) state.events.push({ type: 'strike', node })
  settle(level, state)
  state.struck = []
}

/** Reports what the clock brings in this step */
function announce(level: LevelDef, state: SimState) {
  if (!level.clock) return
  const now = minuteOf(level, state)
  const before = now - DT * rateOf(level)
  const reached = (minute: number) => before < minute - 1e-6 && minute - 1e-6 <= now
  for (const n of level.nodes) {
    if (n.kind === 'load' && n.jobs?.some(j => reached(j.from))) state.events.push({ type: 'arrived', node: n.id })
    if (n.kind === 'earth' && n.during) {
      if (reached(n.during[0] - CREW_NOTICE * rateOf(level))) state.events.push({ type: 'crew-soon', node: n.id })
      if (reached(n.during[0])) state.events.push({ type: 'crew-in', node: n.id })
      if (reached(n.during[1])) state.events.push({ type: 'crew-out', node: n.id })
    }
    if (n.kind === 'source' && n.out) {
      if (reached(n.out[0])) state.events.push({ type: 'link-out', node: n.id })
      if (reached(n.out[1])) state.events.push({ type: 'link-back', node: n.id })
    }
    const step = 'profile' in n && n.profile?.find(([from]) => reached(from))
    if (step) state.events.push({ type: 'changed', node: n.id, amps: step[1] })
  }
}

function runTimers(level: LevelDef, state: SimState) {
  const now = minuteOf(level, state)
  for (const l of level.lines) {
    if (l.device?.kind !== 'timer') continue
    const device = state.devices[l.id]!
    const closed = within([device.from!, device.from! + l.device.minutes], now)
    if (closed !== device.closed) state.events.push({ type: 'timer', line: l.id })
    device.closed = closed
  }
}

/** Jobs, motors and battery banks move on */
function passTime(level: LevelDef, state: SimState, seconds: number) {
  const now = minuteOf(level, state)
  const minutes = seconds * rateOf(level)
  balance(level, state, seconds)
  for (const n of level.nodes) {
    if (n.kind === 'store') {
      const store = state.stores[n.id]!
      const before = store.charge
      store.charge = Math.min(n.capacity, Math.max(0, before - state.feeds[n.id]! * minutes / 60))
      if (before < n.capacity && store.charge === n.capacity) state.events.push({ type: 'full', node: n.id })
      if (before > 0 && store.charge === 0) state.events.push({ type: 'empty', node: n.id })
    }
    if (n.kind === 'chiller') runTank(state, n, minutes)
    if (n.kind !== 'load') continue
    const load = state.loads[n.id]!
    load.starting = Math.max(0, load.starting - seconds)
    const i = jobNow(n, state, now)
    const waits = n.jobs ? i >= 0 : demandOf(level, state, n) > 0
    if (waits && !load.supplied) state.waited += minutes
    if (load.supplied && !n.bank) state.delivered += demandOf(level, state, n) * minutes / 60
    if (i < 0) continue
    const job = n.jobs![i]!
    if (load.supplied) load.served[i]! += minutes
    // A timer that starts with the shift misses the first step
    if (load.served[i]! >= job.minutes - minutes - 1e-3) {
      load.served[i] = job.minutes
      state.events.push({ type: 'served', node: n.id })
      if (jobsOf(level).every(l => jobsDone(l, state))) state.readyAt = now
    }
    else if (job.minutes - load.served[i]! > job.to - now + 1e-3) {
      lose(state, { kind: 'missed', load: n.id })
    }
  }
}

/** Without a source the flywheel answers for every shortage and surplus, until its speed is too far off */
function balance(level: LevelDef, state: SimState, seconds: number) {
  const wheel = flywheelOf(level)
  if (!wheel) return
  const before = inBand(state.hz)
  const minutes = seconds * rateOf(level)
  spin(level, state, seconds, minutes)
  const now = inBand(state.hz)
  if (!now) state.strayed += minutes
  if (now !== before) state.events.push({ type: now ? 'steady' : 'strayed', node: wheel.id })
  if (Math.abs(state.hz - NORMAL_HZ) >= COLLAPSE && alone(level, state)) lose(state, { kind: 'frequency', low: state.hz < NORMAL_HZ })
}

/** Coolant is made while the cold store has power, and shuts itself off once the tank is full */
function runTank(state: SimState, chiller: ChillerDef, minutes: number) {
  const tank = state.stores[chiller.id]!
  const before = tank.charge
  const used = Object.values(state.jackets).reduce((n, j) => n + COOLING[j.cooling].use, 0)
  const made = state.feeds[chiller.id]! < 0 ? chiller.makes : 0
  tank.charge = Math.min(chiller.capacity, Math.max(0, before + (made - used) * minutes))
  if (tank.mode === 'charge' && tank.charge === chiller.capacity) {
    tank.mode = 'rest'
    state.events.push({ type: 'full', node: chiller.id })
  }
  if (before > 0 && tank.charge === 0) state.events.push({ type: 'empty', node: chiller.id })
}

const jobsOf = (level: LevelDef) => level.nodes.filter((n): n is LoadDef => n.kind === 'load' && !!n.jobs)
const jobsDone = (load: LoadDef, state: SimState) => load.jobs!.every((j, i) => state.loads[load.id]!.served[i]! >= j.minutes)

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
      const same = twins(level, state, flows, line)
      for (const id of [line, ...same]) openDevice(level, state, id, 'short')
    }
    else {
      const source = level.nodes.find(n => n.kind === 'source' && !state.sources[n.id]!.tripped && flows.sources[n.id]! > 0)
      if (!source) break
      tripSource(state, source.id)
    }
    flows = solve(level, state)
  }
  if (startMotors(level, state, flows)) flows = solve(level, state)
  write(level, state, flows)
}

/** A motor that just got power draws its starting current from the first moment */
function startMotors(level: LevelDef, state: SimState, flows: Flows): boolean {
  let any = false
  for (const n of level.nodes) {
    if (n.kind !== 'load' || !n.motor) continue
    const load = state.loads[n.id]!
    const on = flows.live.has(n.id)
    if (on && !load.supplied) {
      load.starting = n.motor.seconds
      state.events.push({ type: 'starting', node: n.id })
      any = true
    }
    if (!on) load.starting = 0
  }
  return any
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

/** Fuses of the same size that carry the same short melt together */
function twins(level: LevelDef, state: SimState, flows: Flows, id: LineId): LineId[] {
  const isFuse = (line: LineId) => level.lines.find(l => l.id === line)!.device?.kind === 'fuse'
  if (!isFuse(id)) return []
  const { rating } = state.devices[id]!
  const same = (line: LineId) => state.devices[line]!.rating === rating && Math.abs(Math.abs(flows.lines[line]!) - Math.abs(flows.lines[id]!)) < rating!
  return level.lines.filter(l => l.id !== id && isFuse(l.id) && same(l.id)).map(l => l.id)
}

function openDevice(level: LevelDef, state: SimState, id: LineId, cause: 'overload' | 'short' | 'arc') {
  const device = state.devices[id]!
  device.closed = false
  device.heat = 0
  state.trips++
  if (level.lines.find(l => l.id === id)!.device!.kind === 'fuse') {
    device.blown = true
    state.events.push({ type: 'blow', line: id, cause: cause === 'short' ? 'short' : 'overload' })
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

/** Whether every cable to a node is opened by hand */
const cutOff = (level: LevelDef, state: SimState, id: NodeId) => level.lines.filter(l => l.from === id || l.to === id).every((l) => {
  const device = state.devices[l.id]
  return state.lines[l.id]!.burnt || (device && !device.closed && !device.tripped)
})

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
  state.led = flows.led
  for (const n of level.nodes) {
    if (n.kind === 'source') state.sources[n.id]!.output = flows.sources[n.id]!
    if (n.kind === 'renewable' || n.kind === 'store' || n.kind === 'chiller' || n.kind === 'flywheel') state.feeds[n.id] = flows.feeds[n.id] ?? 0
    if (n.kind === 'load') {
      const load = state.loads[n.id]!
      const supplied = flows.live.has(n.id)
      // A customer that is done has nothing to lose
      if (supplied && !load.supplied && !n.bank) state.events.push({ type: 'supplied', node: n.id })
      else if (load.supplied && !supplied && demandOf(level, state, n) > 0) state.events.push({ type: 'lost-supply', node: n.id })
      load.supplied = supplied
    }
    if (n.kind === 'box') {
      const box = state.boxes[n.id]!
      box.live = flows.live.has(n.id)
      box.isolated = cutOff(level, state, n.id)
    }
    if (n.kind === 'joint') Object.assign(state.joints[n.id]!, { live: flows.live.has(n.id), isolated: cutOff(level, state, n.id) })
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
    line.heat += ((line.flow / l.capacity) ** 2 - COOLING[coolingOn(level, state, l.id)].relief - line.heat) * DT / CABLE_WARMUP
    growIce(level, state, l)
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

/** Ice creeps from a cable that is colder than freezing to the part beside it, and goes the way it came */
function growIce(level: LevelDef, state: SimState, line: LineDef) {
  if (line.device?.kind !== 'cooler') return
  const jacket = state.jackets[line.id]!
  const { heat } = state.lines[line.id]!
  const part = line.device.ices
  const before = jacket.ice
  jacket.ice = heat < 0 ? Math.min(1, before - heat * DT / ICE_TIME) : Math.max(0, before - (0.1 + heat) * DT / THAW_TIME)
  if (before < ICING_AT && jacket.ice >= ICING_AT) state.events.push({ type: 'icing', part })
  if (jacket.frozen !== (jacket.frozen ? jacket.ice > 0.5 : jacket.ice >= 1)) {
    jacket.frozen = !jacket.frozen
    state.events.push({ type: jacket.frozen ? 'frozen' : 'thawed', part })
  }
}

export const looseJoints = (level: LevelDef, seed: number) => level.loose?.orders[seed % level.loose.orders.length] ?? []

/** A loose contact arcs under load. Breakers hear that, and every joint that stays silent under the same load is sound */
function listen(level: LevelDef, state: SimState) {
  if (!level.loose) return
  const loaded = Object.entries(state.joints).filter(([id, joint]) => {
    const enough = loadOf(level, state, id) >= ARCS_FROM
    joint.warm = enough ? joint.warm + DT : 0
    if (!enough) joint.quiet = 0
    return enough
  })
  const arcing = loaded.filter(([, j]) => j.loose && j.warm >= ARC_AFTER - DT / 2).map(([id]) => id)
  const noisy = new Set<NodeId>()
  for (const l of level.lines) {
    if (l.device?.kind !== 'breaker') continue
    const device = state.devices[l.id]!
    const { nodes } = heardBy(level, state, l.id)
    const before = device.arc ?? 0
    device.arc = arcing.some(id => nodes.has(id)) ? before + DT : 0
    if (!device.arc) continue
    nodes.forEach(id => noisy.add(id))
    if (!before) state.events.push({ type: 'arcing', line: l.id })
    if (device.arc < GUARD_TIME - DT / 2) continue
    device.arc = 0
    openDevice(level, state, l.id, 'arc')
  }
  for (const [node, joint] of loaded) {
    joint.quiet = noisy.has(node) ? 0 : joint.quiet + DT
    if (joint.sound || joint.quiet < TEST_TIME - DT / 2) continue
    joint.sound = true
    state.events.push({ type: 'sound', node })
  }
}

export const leakingBox = (level: LevelDef, seed: number) => level.leak?.boxes[seed % level.leak.boxes.length]

/** The boxes the waves break over, in order */
export const wavesOver = (level: LevelDef, seed: number) => level.waves?.orders[seed % level.waves.orders.length] ?? []

function breakWaves(level: LevelDef, state: SimState) {
  wavesOver(level, state.seed).forEach((node, i) => {
    if (state.tick !== Math.round(level.waves!.at[i]! / DT)) return
    const box = state.boxes[node]!
    // No lid to lift: everyone saw it happen
    Object.assign(box, { leaking: true, inspected: true, repaired: false, water: box.water + level.waves!.fills })
    state.events.push({ type: 'wave', node })
  })
}

function leak(level: LevelDef, state: SimState) {
  breakWaves(level, state)
  if (level.leak && state.tick === Math.round(level.leak.start / DT)) {
    state.boxes[leakingBox(level, state.seed)!]!.leaking = true
    state.events.push({ type: 'damp' })
  }
  for (const [node, box] of Object.entries(state.boxes)) {
    const before = box.water
    if (box.leaking) box.water += (box.live ? LEAK_LIVE : LEAK_DEAD) * DT
    if (box.water > SEEP && pumped(level, state, node)) box.water = Math.max(SEEP, box.water - PUMP * DT)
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

export function objectiveMet(level: LevelDef, state: SimState, objective: Objective): boolean {
  switch (objective.kind) {
    case 'supply': return state.loads[objective.load]!.supplied
    case 'jobs': return jobsDone(level.nodes.find((n): n is LoadDef => n.id === objective.load)!, state)
    case 'repair': return level.loose ? Object.values(state.joints).every(j => !j.loose)
      : level.waves ? wavesOver(level, state.seed).every(id => state.boxes[id]!.repaired) : Object.values(state.boxes).some(b => b.repaired)
    case 'in-service': return Object.values(state.boxes).every(b => b.live && !b.leaking) && Object.values(state.joints).every(j => j.live && !j.loose)
  }
}

/** The tighter of a cable and its protection, in amps */
export const limitOf = (level: LevelDef, state: SimState, id: LineId) => Math.min(capacityOf(level, state, id), state.devices[id]?.rating ?? Infinity)

/** Load of a line against its limit */
export const lineRatio = (level: LevelDef, state: SimState, id: LineId) => Math.abs(state.lines[id]!.flow) / limitOf(level, state, id)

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
  return level.objectives.every(o => objectiveMet(level, state, o))
    && !overloaded(level, state)
    && inBand(state.hz)
    && !level.lines.some(l => oversized(level, state, l.id))
}

function judge(level: LevelDef, state: SimState) {
  if (state.status !== 'running') return
  state.stable = inOrder(level, state) ? state.stable + DT : 0
  const quiet = strikesOf(level, state.seed).every(s => s.minute <= minuteOf(level, state))
  const over = quiet && (!level.clock || minuteOf(level, state) >= level.clock.end)
  if (over && state.stable >= level.hold - DT / 2) {
    state.status = 'won'
    state.events.push({ type: 'won' })
  }
}

/** The tank the third lamp can look at: coolant, or the fuel of a generator */
export const tankOf = (level: LevelDef) => chillerOf(level) ?? level.nodes.find((n): n is StoreDef => n.kind === 'store' && !!n.fuel)

export interface Grade { lamps: 1 | 2 | 3, clean: boolean, fast: boolean }

export function grade(level: LevelDef, state: SimState): Grade {
  const clean = state.trips <= level.allowedTrips && !state.wasted && !state.strayed
  const { waiting, ready, spare } = level.clock ?? {}
  const fast = level.night ? scoreOf(level, state).total >= goalPoints(level) : waiting !== undefined
    ? state.waited <= waiting + 1e-3
    : spare !== undefined ? state.stores[tankOf(level)!.id]!.charge >= spare : ready !== undefined ? (state.readyAt ?? Infinity) <= ready : timeOf(state) <= level.par
  return { lamps: (1 + Number(clean) + Number(fast)) as Grade['lamps'], clean, fast }
}

export interface LoadSegment {
  line: LineId
  amps: number
  /** Load against the tighter of cable and protection */
  ratio: number
  /** In seconds */
  start: number
  /** Left out while it lasts */
  end?: number
}

/** Steps to look ahead at a time */
const STRIDE = 5

/** What the watched lines will carry if nobody touches the board. Works on `state` itself, so hand it a copy; `each` sees it at every stride */
export function forecast(level: LevelDef, state: SimState, lines: LineId[], each?: (state: SimState) => void): LoadSegment[] {
  if (!level.clock) return []
  const segments: LoadSegment[] = []
  const open = new Map<LineId, LoadSegment>()
  const note = () => {
    for (const line of lines) {
      const amps = Math.round(Math.abs(state.lines[line]!.flow))
      const last = open.get(line)
      const ratio = lineRatio(level, state, line)
      if (last?.amps === amps && last.ratio === ratio) continue
      if (last) last.end = timeOf(state)
      const next = { line, amps, ratio, start: timeOf(state) }
      open.set(line, next)
      if (amps) segments.push(next)
    }
  }
  note()
  while (minuteOf(level, state) < level.clock.end) {
    state.tick += STRIDE
    runTimers(level, state)
    const flows = solve(level, state)
    write(level, state, startMotors(level, state, flows) ? solve(level, state) : flows)
    passTime(level, state, STRIDE * DT)
    note()
    each?.(state)
  }
  open.forEach(s => (s.end = timeOf(state)))
  return segments
}

export { SHORT_AT, valueAt }
