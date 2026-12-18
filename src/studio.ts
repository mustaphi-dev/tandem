// Distances use the illustration's local coordinates. The measured copy and
// nav, including their actual font metrics, define the edges of the stage.
export type Point = { x: number; y: number }
type Route = { from: Point; to: Point; start: number; speed: number }
export type Station = Point & { scale: number; route?: Route }
type Stage = {
  width: number
  height: number
  top: number
  bottom: number
  nav: number
  boxWidth: number
}
export type Layout = Record<string, Station>

export function arrange({ width: w, height: h, top, bottom, nav, boxWidth }: Stage): Layout {
  const set: Layout = {}
  const place = (name: string, x: number, y: number, scale: number) => {
    set[name] = { x, y, scale }
  }
  const lane = (
    name: string,
    scale: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    start: number,
    speed: number,
  ) => {
    set[name] = {
      x: 0,
      y: 0,
      scale,
      route: { from: { x: x1, y: y1 }, to: { x: x2, y: y2 }, start, speed },
    }
  }
  const above = top - nav,
    below = h - bottom
  const gutter = (w - boxWidth) / 2
  if (h < 520) {
    // A phone on its side has more room next to the prompt than above it.
    const side = Math.min(gutter / 350, h / 570)
    place('library', gutter * 0.49, h * 0.6, side)
    place('planning', w - gutter * 0.5, h * 0.42, side)
    const size = Math.min(top / 120, below / 125, w / 1100)
    lane('courier', size, w * 0.38, top * 0.55, w * 0.62, top * 0.4, 0.23, 34)
    lane('editor', size, w * 0.35, h - below * 0.42, w * 0.62, h - below * 0.55, 0.82, 26)
    return set
  }
  if (w < 720) {
    const upper = Math.min(w / 520, (above - 22) / 185)
    const lower = Math.min(w / 532, (below - 42) / 238)
    const y1 = nav + above * 0.51,
      y2 = bottom + (below - 28) * 0.5
    if (upper > 0.24) {
      place('planning', w * 0.32, y1, upper)
      lane(
        'editor',
        Math.min(upper * 1.09, 1.2),
        w * 0.72,
        y1 - above * 0.17,
        w * 0.89,
        y1 + above * 0.18,
        0.15,
        24,
      )
    }
    if (lower > 0.28) {
      place('library', w * 0.65, y2, lower)
      lane(
        'courier',
        Math.min(lower * 1.17, 1.25),
        w * 0.138,
        y2 + below * 0.19,
        w * 0.26,
        y2 - below * 0.17,
        0.76,
        28,
      )
    }
    return set
  }

  // Give portrait tablets more horizontal room for each workgroup.
  const s = Math.min(w / (w < h ? 1190 : 1510), h / 960, 1.42)
  const left = w * 0.17,
    right = w * 0.817
  const planSize = left + 135 * s + 24 > gutter ? Math.min(s, (above - 26) / 168) : s
  const focusSize = w - right + 102 * s + 24 > gutter ? Math.min(s, (above - 28) / 190) : s
  const upper = Math.min(top - 84 * planSize - 12, Math.max(nav + 90 * planSize + 10, h * 0.225))
  const lower = Math.min(h - 132 * s - 12, Math.max(h * 0.775, bottom + 103 * s + 12))
  const focusY = Math.max(nav + 90 * focusSize + 8, Math.min(h * 0.26, top - 102 * focusSize - 10))
  place('planning', left, upper, planSize)
  place('focus', right, focusY, focusSize)
  place('library', w * 0.202, lower, s)
  place('meeting', right - 10 * s, lower - 9 * s, s)
  const ceiling = Math.min(h * 0.245, top - 52 * s - 12)
  if (ceiling > 72 * s) {
    lane('courier', s, w * 0.36, ceiling, w * 0.655, Math.max(56 * s, ceiling - 0.114 * h), 0.64, 31)
  }
  lane(
    'reviewer',
    s,
    Math.max(w * 0.36, w * 0.202 + 201 * s),
    Math.max(bottom + 55 * s + 10, h * 0.805),
    w * 0.645,
    h * 0.91,
    0.4,
    34,
  )
  // Side paths disappear before their cargo can enter the text area.
  const edge = Math.min(gutter - 55 * s - 22, w * 0.153)
  const high = Math.max(upper + 137 * s, focusY + 144 * s),
    low = lower - 129 * s
  if (edge > 86 * s && low - high > 43 * s) {
    lane('editor', s * 1.12, w * 0.062, low, edge, high, 0.38, 26)
    // A diagonal across the gutter leaves a view of the folder on the
    // return trip, even when the camera sees the back of the courier.
    const inner = Math.min(gutter - 68 * s - 22, w * 0.196)
    const outer = w * 0.054
    const mid = (low + high) / 2 + 7 * s
    const rise = Math.min((low - high) / 2, (inner - outer) * 0.165)
    lane('reader', s * 0.97, w - inner, mid + rise, w - outer, mid - rise, 0.73, 28)
  }
  return set
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const random = (lo: number, high: number) => mix(lo, high, Math.random())
// Screen x is ground x. A unit along ground z travels only sin(elevation)
// in screen y under the workshop's orthographic camera.
export const elevation = 0.366
export const sinPitch = Math.sin(elevation)
type Foot = Point & { yaw: number; lift: number; pitch: number }
export type WalkFrame = Point & { yaw: number; facing: number; stride: number; feet: Foot[] }
type Stance = Point & { yaw: number }
type Motion = 'idle' | 'depart' | 'walk' | 'arrive'

const sweep = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const smooth = (x: number) => x * x * (3 - 2 * x)

// A bend changes the heading throughout a trip. Compute the exact tangent
// in ground space, including when the agent is walking away from the camera.
export function walk(route: Route, scale: number) {
  const { from, to } = route
  const dx = to.x - from.x,
    dy = to.y - from.y
  let departure = route.start,
    target = departure
  let facing = departure < 0.5 ? 1 : -1
  let bend = 0,
    pace = 0,
    count = 2
  let motion: Motion = 'idle',
    progress = 0,
    pause = random(0.2, 1)
  let duration = 1,
    steps = 2
  let pivot = facing * 0.55,
    turn = 0

  function path(t: number): Stance {
    const position = mix(departure, target, t)
    const travel = target - departure
    const tangent = travel * dy + Math.cos(Math.PI * t) * Math.PI * bend
    return {
      x: from.x + dx * position,
      y: from.y + dy * position + Math.sin(Math.PI * t) * bend,
      yaw: Math.atan2(dx * travel, tangent / sinPitch),
    }
  }
  function sample(t: number): Stance {
    if (motion === 'walk') return path(t)
    const pos = motion === 'depart' ? departure : target
    return { x: from.x + dx * pos, y: from.y + dy * pos, yaw: pivot + turn * t }
  }
  function swivel(phase: 'depart' | 'arrive', start: number, end: number) {
    motion = phase
    pivot = start
    turn = sweep(start, end)
    // Short alternating steps let one shoe support the turn at all times.
    steps = Math.max(2, 1 + Math.ceil(Math.abs(turn) / 0.81))
    duration = steps * 0.175
  }
  function next() {
    progress = 0
    switch (motion) {
      case 'idle': {
        departure = target
        facing = departure < 0.28 ? 1 : departure > 0.72 ? -1 : Math.random() < 0.5 ? 1 : -1
        target = facing === 1 ? random(departure + 0.22, 1) : random(0, departure - 0.22)
        const span = Math.abs(target - departure)
        const distance = (Math.hypot(dx, dy) * span) / scale
        bend = random(-1, 1) * Math.min(12, distance * 0.075) * scale
        const depth = (Math.abs(dy) * span + Math.abs(bend) * Math.PI) / sinPitch
        count = 1 + Math.ceil(Math.hypot(dx * span, depth) / (12 * scale))
        pace = Math.max(distance / (route.speed * random(0.84, 1.18)), count / 3.65)
        swivel('depart', pivot, path(0).yaw)
        break
      }
      case 'depart':
        motion = 'walk'
        steps = count
        duration = pace
        break
      case 'walk':
        swivel('arrive', path(1).yaw, facing * 0.55)
        break
      case 'arrive':
        pivot = facing * 0.55
        turn = 0
        motion = 'idle'
        pause = random(1.1, 3.7)
    }
  }
  return (dt: number): WalkFrame => {
    if (dt > 0) {
      if (motion === 'idle') {
        pause -= dt
        if (pause <= 0) next()
      } else if (progress === 1) next()
      else progress = Math.min(1, progress + dt / duration)
    }
    const center = sample(progress)
    const beat = progress * steps
    const index = Math.min(steps - 1, Math.floor(beat))
    const phase = beat - index
    const lift = phase === 1 ? 0 : Math.sin(phase * Math.PI)
    const planted = sample(index / (steps - 1))
    const start = sample(Math.max(0, index - 1) / (steps - 1))
    const end = sample(Math.min(steps - 1, index + 1) / (steps - 1))
    const ease = smooth(phase)
    const height = lift * (motion === 'walk' ? 1 : 0.55)
    const feet = [0, 1].map((i) => {
      const swing = index % 2 === i
      return {
        x: (swing ? mix(start.x, end.x, ease) : planted.x) - center.x,
        y: (swing ? mix(start.y, end.y, ease) : planted.y) - center.y,
        yaw: swing ? start.yaw + sweep(start.yaw, end.yaw) * ease : planted.yaw,
        lift: swing ? height : 0,
        pitch: swing && height > 0 && motion === 'walk' ? Math.sin(phase * Math.PI * 2) * 12 : 0,
      }
    })
    return { ...center, facing, stride: (index % 2 === 0 ? 1 : -1) * height, feet }
  }
}
