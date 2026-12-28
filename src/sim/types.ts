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

export interface SourceDef extends NodeBase { kind: 'source', icon?: string, capacity: number }
/** Joins everything connected to it */
export interface BusDef extends NodeBase { kind: 'bus' }
/** Joins `common` to one of `ports` */
export interface SelectorDef extends NodeBase { kind: 'selector', common: LineId, ports: LineId[], portLabels: string[], initial: number }
export interface LoadDef extends NodeBase {
  kind: 'load'
  icon: string
  demand: number
  /** Seconds of backup supply; losing it ends the shift */
  battery?: number
  /** Junction boxes this load pumps dry while it is supplied */
  pumps?: boolean
}
/** A bus in a box that can leak */
export interface BoxDef extends NodeBase { kind: 'box' }
/** An earthed work site: a dead short as soon as it is energised */
export interface EarthDef extends NodeBase { kind: 'earth' }

export type NodeDef = SourceDef | BusDef | SelectorDef | LoadDef | BoxDef | EarthDef

export type DeviceDef =
  | { kind: 'switch', label: string, closed: boolean }
  | { kind: 'breaker', label: string, rating: number, closed: boolean }
  | { kind: 'fuse', label: string, rating: number | null }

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

export interface LevelDef {
  id: string
  number: number
  title: string
  tagline: string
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

export type PanelName = 'details' | 'order' | 'hints' | 'log' | 'load' | 'faults' | 'clock'

export interface GuideStep {
  title: string
  text: string
  /** What the step points at */
  target: { part: string } | { meter: LineId } | { panel: PanelName }
  /** Ends the step once one of these is reached; without it the clock waits for the player to read on */
  until?: Goal[]
  /** Leaves the step out unless this is the case */
  when?: Goal
}

export type Goal =
  | { kind: 'closed' | 'off' | 'tripped', line: LineId }
  | { kind: 'turned', node: NodeId, position: number }
  | { kind: 'fused', line: LineId, rating: number }
  | { kind: 'selected', id: string }
  | { kind: 'inspected' | 'repaired', node: NodeId }
  | { kind: 'won' }

export type Objective =
  | { kind: 'supply', load: NodeId }
  | { kind: 'repair' }
  | { kind: 'in-service' }

export interface DeviceState {
  closed: boolean
  tripped: boolean
  rating: number | null
  blown: boolean
  /** Thermal memory; opens at 1 */
  heat: number
}

export interface LineState {
  /** Signed current, positive from `from` to `to` */
  flow: number
  live: boolean
  /** Whether the stretch from each end up to the device is energised */
  hot: [boolean, boolean]
  /** Settles at (load / capacity)²; damage starts above 1 */
  heat: number
  damage: number
  burnt: boolean
}

export interface LoadState { supplied: boolean, battery: number }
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

export type SimEvent =
  | { type: 'trip', line: LineId, cause: 'overload' | 'short' }
  | { type: 'blow', line: LineId, cause: 'overload' | 'short' }
  | { type: 'source-trip', node: NodeId }
  | { type: 'short', node: NodeId }
  | { type: 'smoke' | 'fire' | 'burnt', line: LineId }
  | { type: 'damp' }
  | { type: 'inspected' | 'dry' | 'repaired', node: NodeId }
  | { type: 'supplied' | 'lost-supply', node: NodeId }
  | { type: 'won' }
  | { type: 'lost', reason: LossReason }

export type LossReason =
  | { kind: 'burnt', line: LineId }
  | { kind: 'battery', load: NodeId }
  | { kind: 'flood', box: NodeId }
  | { kind: 'fuses' }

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
  lines: Record<LineId, LineState>
  devices: Record<LineId, DeviceState>
  stock: number[]
  /** Seconds the grid has been in order */
  stable: number
  trips: number
  /** Emptied by the caller */
  events: SimEvent[]
}

export type Action =
  | { type: 'toggle', line: LineId }
  | { type: 'select', node: NodeId, position: number }
  | { type: 'fuse', line: LineId, rating: number | null }
  | { type: 'inspect', node: NodeId }
  | { type: 'repair', node: NodeId }
  | { type: 'reset-source', node: NodeId }

export type ActionResult = { ok: true } | { ok: false, reason: string }
