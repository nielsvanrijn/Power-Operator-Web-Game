import type { Point } from '../sim/types'

export interface BoltOptions {
  color: string
  /** Seconds before it starts */
  delay?: number
  /** Seconds the head needs to run the path */
  travel?: number
  /** Length of the lit stretch behind the head in px; all of it by default */
  tail?: number
  /** Seconds to die out once the head has arrived */
  fade?: number
  /** Px the lightning strays from the cable */
  stray?: number
  width?: number
  alpha?: number
}

interface Bolt extends Required<BoltOptions> {
  points: Point[]
  normals: Point[]
  offsets: number[]
  forks: { at: number, reach: Point[] }[]
  age: number
  reshape: number
}

/** Px between two kinks */
const STEP = 9
const RESHAPE = 0.055
const MOST = 60

const spread = (n: number) => (Math.random() * 2 - 1) * n

/** Lightning along paths, on one canvas that only draws while something is alive */
export function createBolts(canvas: () => HTMLCanvasElement | null | undefined) {
  let bolts: Bolt[] = []
  let raf = 0
  let last = 0

  function shape(b: Bolt) {
    b.offsets = b.points.map((_, i) => spread(b.stray) * Math.min(1, i / 2, (b.points.length - 1 - i) / 2))
    b.forks = b.stray < 4 ? [] : Array.from({ length: Math.ceil(b.points.length / 14) }, () => {
      const at = Math.floor(Math.random() * b.points.length)
      const side = Math.random() < 0.5 ? -1 : 1
      const [nx, ny] = b.normals[at]!
      let [x, y] = [0, 0]
      return { at, reach: Array.from({ length: 3 }, (): Point => {
        x += nx * side * b.stray * 0.8 + spread(4)
        y += ny * side * b.stray * 0.8 + spread(4)
        return [x, y]
      }) }
    })
  }

  /** `d` is an SVG path in px */
  function strike(d: string, options: BoltOptions & { reverse?: boolean, from?: number, to?: number }) {
    if (bolts.length >= MOST) return
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    const whole = path.getTotalLength()
    const [from, to] = [whole * (options.from ?? 0), whole * (options.to ?? 1)]
    const count = Math.max(2, Math.round((to - from) / STEP))
    const points = Array.from({ length: count + 1 }, (_, i): Point => {
      const p = path.getPointAtLength(from + (to - from) * i / count)
      return [p.x, p.y]
    })
    if (options.reverse) points.reverse()
    const normals = points.map((_, i): Point => {
      const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(count, i + 1)]!]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [(a[1] - b[1]) / length, (b[0] - a[0]) / length]
    })
    const bolt: Bolt = { delay: 0, travel: 0.2, tail: Infinity, fade: 0.25, stray: 4, width: 1.4, alpha: 1, ...options, points, normals, offsets: [], forks: [], age: 0, reshape: 0 }
    shape(bolt)
    bolts.push(bolt)
    if (raf) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }

  function draw(ctx: CanvasRenderingContext2D, b: Bolt) {
    const t = b.age - b.delay
    if (t < 0) return
    const run = b.travel ? Math.min(1, t / b.travel) : 1
    const alpha = b.alpha * (run < 1 ? 1 : Math.max(0, 1 - (t - b.travel) / b.fade))
    const head = Math.max(1, Math.round(run * (b.points.length - 1)))
    const start = Math.max(0, head - Math.round(b.tail / STEP))
    const at = (i: number): Point => [b.points[i]![0] + b.normals[i]![0] * b.offsets[i]!, b.points[i]![1] + b.normals[i]![1] * b.offsets[i]!]
    ctx.beginPath()
    for (let i = start; i <= head; i++) ctx.lineTo(...at(i))
    for (const f of b.forks) {
      if (f.at < start || f.at > head) continue
      const [x, y] = at(f.at)
      ctx.moveTo(x, y)
      for (const [dx, dy] of f.reach) ctx.lineTo(x + dx, y + dy)
    }
    // Wide and faint to thin and white: a glow without blur filters
    for (const [width, strength, color] of [[9, 0.14, b.color], [4, 0.4, b.color], [1, 0.95, '#fff']] as const) {
      ctx.lineWidth = b.width * width
      ctx.globalAlpha = alpha * strength
      ctx.strokeStyle = color
      ctx.stroke()
    }
    if (run >= 1) return
    const [x, y] = at(head)
    const glow = ctx.createRadialGradient(x, y, 0, x, y, b.width * 9)
    glow.addColorStop(0, '#fff')
    glow.addColorStop(0.25, b.color)
    glow.addColorStop(1, 'transparent')
    ctx.globalAlpha = alpha * 0.8
    ctx.fillStyle = glow
    ctx.fillRect(x - 20, y - 20, 40, 40)
  }

  function frame(now: number) {
    raf = 0
    const cv = canvas()
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const ratio = Math.min(2, devicePixelRatio)
    const [w, h] = [Math.round(cv.clientWidth * ratio), Math.round(cv.clientHeight * ratio)]
    if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h]
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight)
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.globalCompositeOperation = 'lighter'
    for (const b of bolts) {
      b.age += dt
      b.reshape += dt
      if (b.reshape > RESHAPE) {
        b.reshape = 0
        shape(b)
      }
      draw(ctx, b)
    }
    ctx.globalAlpha = 1
    bolts = bolts.filter(b => b.age < b.delay + b.travel + b.fade)
    if (bolts.length) raf = requestAnimationFrame(frame)
    else ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight)
  }

  function clear() {
    cancelAnimationFrame(raf)
    raf = 0
    bolts = []
    const cv = canvas()
    cv?.getContext('2d')?.clearRect(0, 0, cv.width, cv.height)
  }

  return { strike, clear }
}
