// Distances use the illustration's local coordinates. The measured copy and
// nav, including their actual font metrics, define the edges of the stage.
type Point = { x: number; y: number }
type Route = { from: Point; to: Point; start: number; speed: number }
type Station = Point & { scale: number; route?: Route }
type Stage = {
  width: number
  height: number
  top: number
  bottom: number
  nav: number
  boxWidth: number
}
type Layout = Record<string, Station>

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
    const upper = Math.min(w / 476, (above - 22) / 185)
    const lower = Math.min(w / 495, (below - 42) / 238)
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
        w * 0.12,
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
  const s = Math.min(w / (w < h ? 1070 : 1320), h / 830, 1.55)
  const left = w * 0.16,
    right = w * 0.817
  const planSize = left + 135 * s + 24 > gutter ? Math.min(s, (above - 26) / 168) : s
  const focusSize = w - right + 102 * s + 24 > gutter ? Math.min(s, (above - 28) / 190) : s
  const upper = Math.min(top - 84 * planSize - 12, Math.max(nav + 90 * planSize + 10, h * 0.205))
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
    lane('reader', s * 0.97, w - edge, low + 17 * s, w - w * 0.063, high, 0.73, 28)
  }
  return set
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const random = (lo: number, high: number) => mix(lo, high, Math.random())
const turn = (x: number, y: number) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`
const rotate = (d: number) => `rotate(${d.toFixed(2)})`
const transform = (node: Element | null, value: string) => node?.setAttribute('transform', value)

type Foot = Point & { lift: number; pitch: number }
type WalkFrame = Point & { facing: number; stride: number; feet: Foot[] }

// Every trip is a whole number of steps. Both feet start and finish together.
// During each step one foot stays at a fixed point on the ground while the
// other swings through to the next foothold. Measure in scene coordinates
// so sloping paths work just like horizontal ones.
export function walk(route: Route, scale: number) {
  const { from, to } = route
  const length = Math.hypot(to.x - from.x, to.y - from.y) / scale
  let departure = route.start,
    target = departure,
    progress = 1,
    rest = 0
  let facing = departure < 0.5 ? 1 : -1
  let steps = 2,
    bend = 0,
    speed = route.speed
  function sample(t: number) {
    const position = mix(departure, target, t)
    return {
      x: mix(from.x, to.x, position),
      y: mix(from.y, to.y, position) + Math.sin(t * Math.PI) * bend,
    }
  }
  return (dt: number): WalkFrame => {
    if (progress === 1 && rest <= 0 && dt > 0) {
      departure = target
      facing = departure < 0.28 ? 1 : departure > 0.72 ? -1 : Math.random() < 0.5 ? 1 : -1
      target = facing === 1 ? random(departure + 0.22, 1) : random(0, departure - 0.22)
      const distance = Math.abs(target - departure) * length
      bend = random(-1, 1) * Math.min(12, distance * 0.1) * scale
      // Limit the vertical reach as well as stride length. When crossing
      // the stage in depth, keep the rear shoe clear of the body and props.
      const depth = Math.abs(((target - departure) * (to.y - from.y)) / scale)
      const verticalTravel = depth + (Math.abs(bend) * Math.PI) / scale
      steps = 1 + Math.ceil(Math.max(distance / 10, verticalTravel / 6))
      speed = Math.min((route.speed * random(0.84, 1.18)) / distance, 3.45 / steps)
      progress = 0
    }
    if (progress < 1) {
      progress = Math.min(1, progress + dt * speed)
      if (progress === 1) rest = random(1.1, 3.7)
    } else rest -= dt

    const center = sample(progress)
    const beat = progress * steps
    const index = Math.min(steps - 1, Math.floor(beat))
    const phase = beat - index
    const lift = phase === 1 ? 0 : Math.sin(phase * Math.PI)
    const planted = sample(index / (steps - 1))
    const start = sample(Math.max(0, index - 1) / (steps - 1))
    const end = sample(Math.min(steps - 1, index + 1) / (steps - 1))
    const ease = phase * phase * (3 - 2 * phase)
    const feet = [0, 1].map((i) => {
      const swing = index % 2 === i
      return {
        x: (swing ? mix(start.x, end.x, ease) : planted.x) - center.x,
        y: (swing ? mix(start.y, end.y, ease) : planted.y) - center.y,
        lift: swing ? lift : 0,
        pitch: swing && lift > 0 ? Math.sin(phase * Math.PI * 2) * 12 : 0,
      }
    })
    return { ...center, facing, stride: (index % 2 === 0 ? 1 : -1) * lift, feet }
  }
}

// The knee and heel move together. A seated actor swings its lower legs
// gently over the cube edge instead of borrowing a walking pose.
function legRig(node: SVGGElement) {
  const side = Number(node.dataset.leg)
  const shin = node.querySelector('[data-shin]')!
  const shoe = node.querySelector('[data-foot]')!
  const contact = node.querySelector('[data-contact]')
  return (clock: number, scale: number, rise: number, foot?: Foot) => {
    const sitting = !contact
    const swing = Math.sin(clock * 2.3) * side
    const x = sitting ? side * 2 + 2.6 * swing : (foot?.x ?? 0) / scale
    const ground = sitting ? 64 - 2 * side - 2.5 * swing : 47 + (foot?.y ?? 0) / Math.abs(scale)
    const lift = foot?.lift ?? 0
    const y = ground - lift * 5.5
    const pitch = sitting ? -9 - 7 * swing : (foot?.pitch ?? 0)
    const hip = (sitting ? 26 : 13) + rise
    const knee = sitting ? 41 : (hip + y) / 2
    shin.setAttribute(
      'd',
      `M0 ${hip} Q${(x * 0.4 + 1).toFixed(2)} ${knee} ${x.toFixed(2)} ${(y - 7).toFixed(2)}`,
    )
    transform(shoe, turn(x, y) + rotate(pitch))
    if (contact) {
      transform(contact, turn(x, ground))
      contact.setAttribute('opacity', String(1 - lift * 0.85))
    }
  }
}

function rig(node: SVGGElement) {
  const part = (name: string) => node.querySelector(`[data-${name}]`)
  const body = part('body'),
    eyes = part('eyes'),
    tool = part('tool'),
    tap = part('tap'),
    facing = part('facing')
  const legs = [...node.querySelectorAll<SVGGElement>('[data-leg]')].map(legRig)
  const job = node.dataset.actor,
    ghost = node.dataset.shape === 'ghost'
  const phase = random(0, 8),
    tempo = random(0.83, 1.17)
  const direction = Number(node.dataset.direction)
  // Each actor has a fixed pose relative to the furniture or walking path.
  const local = (node.parentNode as SVGGElement).transform.baseVal.consolidate()!.matrix
  let nextBlink = random(0.6, 4.4),
    attention = 0,
    turnTo = direction
  return (t: number, dt: number, pointer: Point | null, scale: number, trip?: WalkFrame) => {
    const clock = t * tempo + phase
    const busy = Math.max(0, Math.sin(clock * 1.27))
    const rocking = Math.sin(clock * 2.4)
    const step = ghost ? 0 : (trip?.stride ?? 0)
    const travel = trip?.facing
    const base = trip ? -10 : node.dataset.pose === 'stand' ? -6 : 0
    const tilt = rocking * 1.35 + step * 3
    const rise = ghost ? Math.sin(clock * 2) * 4 : base + rocking * 0.9 - Math.abs(step) * 2.3
    if (travel && travel !== turnTo) {
      transform(facing, `scale(${travel} 1)`)
      turnTo = travel
    }
    let dx = 0,
      dy = 0
    if (pointer) {
      const x = (pointer.x - local.e) / local.a,
        y = (pointer.y - local.f) / local.d
      const near = Math.max(0, 1 - Math.hypot(x, y) / 210)
      dx = turnTo * x * near * 0.085
      dy = y * near * 0.048
    }
    attention = mix(attention, Math.max(-5, Math.min(5, dx)), Math.min(1, dt * 9))
    if (t > nextBlink + 0.17) nextBlink = t + random(2, 6)
    const blink = dt > 0 && t > nextBlink ? Math.max(0.08, Math.abs(t - nextBlink - 0.085) / 0.085) : 1
    const look = job === 'point' ? -2 : job === 'meet' ? 0 : 1
    transform(
      eyes,
      turn(attention + Math.sin(clock * 1.2) * 2, look + dy + busy * 1.6) +
        ` scale(1 ${blink.toFixed(2)})`,
    )
    transform(body, turn(0, rise) + rotate(tilt))
    legs.forEach((animate, i) => animate(clock, scale * local.a * turnTo, rise, trip?.feet[i]))
    if (tap) transform(tap, rotate(Math.sin(clock * 16) * busy * 10))
    if (tool) {
      const gesture = job === 'point' || job === 'meet' || job === 'wave'
      transform(
        tool,
        gesture
          ? rotate(-5 - busy * (19 + Math.sin(clock * 7) * 8))
          : turn(0, -busy * 3) + rotate(2 * Math.sin(clock * 3)),
      )
    }
  }
}

export function mountStudio(scene: HTMLElement, copy: HTMLElement, nav: HTMLElement) {
  const groups = [...scene.querySelectorAll<SVGGElement>('[data-station]')].map((node) => ({
    node,
    actors: [...node.querySelectorAll<SVGGElement>('[data-actor]')].map(rig),
  }))
  let pointer: Point | null = null
  let active = false,
    frame = 0,
    previous = 0,
    time = 0
  let motions: Array<(dt: number) => void> = []
  function layout() {
    if (!scene.clientWidth) return
    const origin = scene.getBoundingClientRect().top
    const { top, bottom, width } = copy.getBoundingClientRect()
    const plan = arrange({
      width: scene.clientWidth,
      height: scene.clientHeight,
      top: top - origin,
      bottom: bottom - origin,
      boxWidth: width,
      nav: nav.getBoundingClientRect().bottom - origin,
    })
    motions = []
    for (const { node, actors } of groups) {
      const station = plan[node.dataset.station!]
      node.style.display = station ? '' : 'none'
      if (!station) continue
      const { x, y, scale, route } = station
      const move = route && walk(route, scale)
      const place = (p: Point) => transform(node, turn(p.x, p.y) + ` scale(${scale})`)
      place({ x, y })
      motions.push((dt) => {
        const trip = move?.(dt)
        const point = trip ?? station
        if (trip) place(trip)
        const relative = pointer && {
          x: (pointer.x - point.x) / scale,
          y: (pointer.y - point.y) / scale,
        }
        for (const animate of actors) animate(time, dt, relative, scale, trip)
      })
    }
    for (const move of motions) move(0)
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (now - previous < 1000 / 30 - 1) return
    const dt = Math.min((now - previous) / 1000, 0.065)
    previous = now
    time += dt
    for (const move of motions) move(dt)
  }
  function sync() {
    cancelAnimationFrame(frame)
    previous = 0
    if (active && !document.hidden) frame = requestAnimationFrame(tick)
  }
  const resize = new ResizeObserver(layout)
  for (const item of [scene, copy, nav]) resize.observe(item)
  document.addEventListener('visibilitychange', sync)
  const stage = scene.parentElement!
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse')
      pointer = { x: e.clientX, y: e.clientY + (stage.parentElement?.scrollTop || 0) }
  })
  stage.addEventListener('pointerleave', () => {
    pointer = null
  })
  return (running: boolean) => {
    active = running
    if (!active) {
      pointer = null
      if (!scene.closest('[hidden]')) for (const move of motions) move(0)
    }
    sync()
  }
}
