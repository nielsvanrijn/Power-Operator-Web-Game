export type NodeId = string
export type LineId = string

/** Grid coordinates; the board scales them to the space it has */
export type Point = readonly [number, number]
export type LayoutName = 'wide' | 'tall'
export type PerLayout<T> = Record<LayoutName, T>

interface NodeBase {
  id: NodeId
  label: string
  at: PerLayout<Point>
}

export interface SourceDef extends NodeBase {
  kind: 'source'
  icon?: string
  capacity: number
  /** Gives nothing in these hours, as the plan says */
  out?: Span
}
/** Joins everything connected to it */
export interface BusDef extends NodeBase { kind: 'bus' }
/** Joins `common` to one of `ports` */
export interface SelectorDef extends NodeBase { kind: 'selector', common: LineId, ports: LineId[], portLabels: string[], initial: number }
export interface LoadDef extends NodeBase {
  kind: 'load'
  icon: string
  demand: number
  /** Demand by the clock, instead of a fixed one */
  profile?: Profile
  /** Only needs power for these, and draws nothing in between */
  jobs?: Job[]
  /** Draws this much more for a moment after it gets power */
  motor?: { amps: number, seconds: number }
  /** Seconds of backup supply; losing it ends the shift */
  battery?: number
  /** A load bank: draws its demand only while the operator tests with it */
  bank?: boolean
  /** Junction boxes this load pumps dry while it is supplied */
  pumps?: boolean
  /** Has one hose, so it only pumps the box the operator lays it to */
  hose?: boolean
}
/** A bus in a box that can leak */
export interface BoxDef extends NodeBase { kind: 'box' }
/** Two cable ends in a clamp, which can be loose without showing it */
export interface JointDef extends NodeBase { kind: 'joint' }
/** An earthed work site: a dead short as soon as it is energised. With `during` only while the crew is there, and a plain joint otherwise */
export interface EarthDef extends NodeBase { kind: 'earth', during?: Span }
/** Sun or wind: feeds in what the weather gives, but only into a grid that is already live */
export interface RenewableDef extends NodeBase { kind: 'renewable', icon: string, profile: Profile }
/** A battery bank the operator sets to charge, to supply or to rest */
export interface StoreDef extends NodeBase {
  kind: 'store'
  /** In Ah */
  capacity: number
  initial: number
  /** Amps it draws while charging */
  charging: number
  /** Amps it feeds in */
  supply: number
  /** A generator with a tank: it can only supply or rest */
  fuel?: boolean
}

/** Holds a grid without a source together: it gives what is missing and takes what is left over, and its speed is the frequency */
export interface FlywheelDef extends NodeBase {
  kind: 'flywheel'
  /** Ampere-minutes that change the frequency by 1 Hz */
  inertia: number
}

/** A cold store with a tank of coolant for every jacket on the board */
export interface ChillerDef extends NodeBase {
  kind: 'chiller'
  /** In litres */
  capacity: number
  initial: number
  /** Amps it draws while making coolant */
  charging: number
  /** Litres per minute */
  makes: number
}

export type NodeDef = SourceDef | BusDef | SelectorDef | LoadDef | BoxDef | JointDef | EarthDef | RenewableDef | StoreDef | ChillerDef | FlywheelDef

export type StoreMode = 'rest' | 'charge' | 'supply'
export type Cooling = 0 | 1 | 2

/** From and to, in minutes since midnight */
export type Span = readonly [from: number, to: number]
/** Amps from a minute on, until the next entry */
export type Profile = (readonly [minute: number, amps: number])[]
export interface Job {
  from: number
  to: number
  /** Minutes of power it needs somewhere in that time */
  minutes: number
}

export type DeviceDef =
  | { kind: 'switch', label: string, closed: boolean }
  | { kind: 'breaker', label: string, rating: number, closed: boolean }
  | { kind: 'fuse', label: string, rating: number | null }
  /** Closes by itself at a set time, for a fixed number of minutes */
  | { kind: 'timer', label: string, from: number, minutes: number, within: Span }
  /** A cooling jacket: the cable takes more, but too cold for its load it freezes the switch or junction in `ices` */
  | { kind: 'cooler', label: string, ices: string }

/** Colour of a feeder and of everything it supplies */
export type Tone = 'blue' | 'violet'

export interface LineDef {
  id: LineId
  from: NodeId
  to: NodeId
  capacity: number
  device?: DeviceDef
  /** Marks this line as a feeder */
  tone?: Tone
  /** Corners between the two ends */
  via?: Partial<PerLayout<Point[]>>
  /** Where the device sits on the free cable between the two parts, 0–1; halfway by default */
  deviceAt?: Partial<PerLayout<number>>
  /** Shows a load meter at this point of the free cable, 0–1 */
  meterAt?: Partial<PerLayout<number>>
}

/** What a remaining fuse has to be able to do, as an inclusive range of ratings */
export interface FuseNeed { min: number, max: number }

/** A shift by the clock: it ends at a set time instead of as soon as everything works */
export interface ClockDef {
  start: number
  end: number
  /** Minutes per second */
  rate: number
  /** Third lamp: the most minutes customers may have waited together */
  waiting?: number
  /** Third lamp instead: the time all jobs have to be done by */
  ready?: number
  /** Third lamp instead: the coolant or fuel to have left */
  spare?: number
}

/** Branches that come down on cables, each a short that burns away in the same flash */
export interface StormDef {
  /** When it can be expected, for the plan */
  during?: Span
  /** Minutes at which something falls */
  at: number[]
  /** Where, in that order; the seed picks one of these lists */
  orders: NodeId[][]
}

/** Waves over the quay: each half fills a box and leaves it leaking, in plain sight */
export interface WavesDef {
  /** When they can be expected, for the plan */
  during?: Span
  /** In seconds */
  at: number[]
  /** Which box, in that order; the seed picks one of these lists */
  orders: NodeId[][]
  /** Water each one brings, 0–1 */
  fills: number
}

export interface LevelDef {
  id: string
  number: number
  title: string
  tagline: string
  /** The training that explains what this shift needs */
  prepare?: string
  /** Marks a training level, which explains itself while it is played */
  training?: Training
  briefing: string[]
  /** The new idea of this level */
  lesson?: { title: string, text: string }
  objectives: Objective[]
  hints: string[]
  size: PerLayout<Point>
  nodes: NodeDef[]
  lines: LineDef[]
  fuseStock?: number[]
  /** The level is lost once the usable fuses can't cover all of these */
  fuseNeeds?: FuseNeed[]
  /** One of `boxes` starts leaking at `start`; the seed picks which */
  leak?: { start: number, boxes: NodeId[] }
  waves?: WavesDef
  /** Joints with a loose contact; the seed picks one of these lists. `clamps` is how many can be replaced */
  loose?: { orders: NodeId[][], clamps: number }
  storm?: StormDef
  clock?: ClockDef
  /** Generated from its number, and played for points */
  night?: { number: number, temper: string }
  /** The clock waits until the player starts it */
  planFirst?: boolean
  /** Seconds everything has to stay in order */
  hold: number
  par: number
  /** Trips and blown fuses that still count as clean work */
  allowedTrips: number
}

export interface Training {
  icon: string
  guide: GuideStep[]
  /** Summed up once the training is done */
  learned: string[]
}

export type PanelName = 'details' | 'order' | 'hints' | 'log' | 'load' | 'frequency' | 'faults' | 'clock' | 'skip'

export interface GuideStep {
  title: string
  text: string
  /** What the step points at */
  target: { part: string } | { meter: LineId } | { panel: PanelName }
  /** Ends the step once one of these is reached; without it the clock waits for the player to read on */
  until?: Goal[]
  /** Leaves the step out unless this is the case */
  when?: Goal
  /** The clock waits for the player to do it */
  still?: boolean
}

export type Goal =
  | { kind: 'closed' | 'off' | 'tripped', line: LineId }
  | { kind: 'turned', node: NodeId, position: number }
  | { kind: 'fused', line: LineId, rating: number }
  | { kind: 'selected', id: string }
  | { kind: 'inspected' | 'repaired' | 'sound', node: NodeId }
  | { kind: 'testing', node: NodeId, on: boolean }
  /** The hose lies at this box */
  | { kind: 'hosed', node: NodeId }
  | { kind: 'mode', node: NodeId, mode: StoreMode }
  | { kind: 'cooled', line: LineId, cooling: Cooling }
  | { kind: 'frozen' | 'thawed', part: string }
  | { kind: 'charged', node: NodeId, amount: number }
  | { kind: 'frequency', above?: number, below?: number }
  /** A job done, or a motor up to speed */
  | { kind: 'served' | 'running', node: NodeId }
  | { kind: 'blown', line: LineId }
  /** Two timers that no longer overlap */
  | { kind: 'apart', lines: [LineId, LineId] }
  | { kind: 'reached', minute: number }
  | { kind: 'started' }
  | { kind: 'won' }

export type Objective =
  | { kind: 'supply', load: NodeId }
  | { kind: 'jobs', load: NodeId }
  | { kind: 'repair' }
  | { kind: 'in-service' }

export interface DeviceState {
  closed: boolean
  tripped: boolean
  rating: number | null
  blown: boolean
  /** Thermal memory; opens at 1 */
  heat: number
  /** Minute a timer closes */
  from?: number
  /** Seconds the guard of a breaker has been hearing an arc */
  arc?: number
}

export interface LineState {
  /** Signed current, positive from `from` to `to` */
  flow: number
  live: boolean
  /** Whether the stretch from each end up to the device is energised */
  hot: [boolean, boolean]
  /** Settles at (load / capacity)², less what a jacket carries off; damage starts above 1 */
  heat: number
  damage: number
  burnt: boolean
}

export interface LoadState {
  supplied: boolean
  battery: number
  /** Minutes of power each job had */
  served: number[]
  /** Seconds a motor still needs to come up to speed */
  starting: number
  /** Whether a load bank is switched on */
  on?: boolean
}
export interface StoreState { mode: StoreMode, charge: number }
export interface JacketState {
  cooling: Cooling
  /** 0–1 on the part it can freeze */
  ice: number
  /** Stuck from full ice until half of it is gone */
  frozen: boolean
}
export interface SourceState { tripped: boolean, output: number, heat: number }
export interface BoxState {
  leaking: boolean
  /** 0–1 */
  water: number
  live: boolean
  /** Every cable to the box opened by hand */
  isolated: boolean
  inspected: boolean
  repaired: boolean
}

export interface JointState {
  /** For the operator to find out; nothing on the board may give it away */
  loose: boolean
  /** Seconds it has carried enough to arc */
  warm: number
  /** Seconds of that without a sound on its feeder */
  quiet: number
  /** Passed its test */
  sound: boolean
  replaced: boolean
  live: boolean
  isolated: boolean
}

export type SimEvent =
  | { type: 'trip', line: LineId, cause: 'overload' | 'short' | 'arc' }
  | { type: 'blow', line: LineId, cause: 'overload' | 'short' }
  | { type: 'source-trip', node: NodeId }
  /** Something falls on the cable here */
  | { type: 'strike', node: NodeId }
  | { type: 'short', node: NodeId }
  | { type: 'smoke' | 'fire' | 'burnt', line: LineId }
  | { type: 'damp' }
  /** A wave breaks over this box */
  | { type: 'wave', node: NodeId }
  | { type: 'inspected' | 'dry' | 'repaired', node: NodeId }
  /** The guard of this breaker hears an arc */
  | { type: 'arcing', line: LineId }
  /** A joint passed its test, or got a new clamp it did not need */
  | { type: 'sound' | 'wasted', node: NodeId }
  | { type: 'supplied' | 'lost-supply', node: NodeId }
  /** A load comes for a job, or is done with it */
  | { type: 'arrived' | 'served', node: NodeId }
  | { type: 'crew-soon' | 'crew-in' | 'crew-out', node: NodeId }
  /** A load or a renewable changes by the clock */
  | { type: 'changed', node: NodeId, amps: number }
  | { type: 'timer', line: LineId }
  | { type: 'starting', node: NodeId }
  | { type: 'full' | 'empty', node: NodeId }
  /** A source goes out by the plan, or comes back */
  | { type: 'link-out' | 'link-back', node: NodeId }
  /** The frequency leaves its band, or is back in it */
  | { type: 'strayed' | 'steady', node: NodeId }
  /** Ice starts to grow on a switch or junction, locks it, and lets go again */
  | { type: 'icing' | 'frozen' | 'thawed', part: string }
  | { type: 'won' }
  | { type: 'lost', reason: LossReason }

export type LossReason =
  | { kind: 'burnt', line: LineId }
  | { kind: 'battery', load: NodeId }
  | { kind: 'flood', box: NodeId }
  | { kind: 'fuses' }
  | { kind: 'clamps' }
  | { kind: 'missed', load: NodeId }
  /** The frequency ran away, down or up */
  | { kind: 'frequency', low: boolean }

export interface SimState {
  /** Steps taken so far */
  tick: number
  seed: number
  status: 'running' | 'won' | 'lost'
  loss?: LossReason
  sources: Record<NodeId, SourceState>
  selectors: Record<NodeId, number>
  loads: Record<NodeId, LoadState>
  boxes: Record<NodeId, BoxState>
  /** The box the pump station has its hose in */
  hose?: NodeId
  joints: Record<NodeId, JointState>
  /** Clamps left, and those that went on a sound joint */
  clamps: number
  wasted: number
  /** Battery banks, and the tank of a cold store */
  stores: Record<NodeId, StoreState>
  jackets: Record<LineId, JacketState>
  /** Amps renewables, stores and a flywheel feed in; negative while they take */
  feeds: Record<NodeId, number>
  lines: Record<LineId, LineState>
  devices: Record<LineId, DeviceState>
  stock: number[]
  /** Where something lies on the cable at this very moment */
  struck: NodeId[]
  /** Seconds the grid has been in order */
  stable: number
  trips: number
  /** Frequency in Hz, and the minutes it was outside its band */
  hz: number
  strayed: number
  /** Whether a source keeps the flywheel at speed */
  led: boolean
  /** Ah that reached customers, and boxes repaired */
  delivered: number
  repairs: number
  /** Minutes that customers waited for power, added up */
  waited: number
  /** Minute at which the last job was done */
  readyAt?: number
  /** Emptied by the caller */
  events: SimEvent[]
}

export type Action =
  | { type: 'toggle', line: LineId }
  | { type: 'select', node: NodeId, position: number }
  | { type: 'fuse', line: LineId, rating: number | null }
  | { type: 'inspect', node: NodeId }
  | { type: 'repair', node: NodeId }
  | { type: 'hose', node: NodeId }
  | { type: 'reset-source', node: NodeId }
  | { type: 'test', node: NodeId, on: boolean }
  | { type: 'mode', node: NodeId, mode: StoreMode }
  | { type: 'cool', line: LineId, cooling: Cooling }
  | { type: 'program', line: LineId, from: number }

export type ActionResult = { ok: true } | { ok: false, reason: string }
