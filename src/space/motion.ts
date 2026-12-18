import { walk, type Layout, type Point, type WalkFrame } from '../studio.ts'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (v: number) => v * v * (3 - 2 * v)
const move = (node: SVGElement, transform: string) => node.setAttribute('transform', transform)

// Separate the face from the silhouette. The outer eye compresses as it
// approaches the contour, and the distance between the eyes foreshortens.
export function face(x: number, y: number, open: number) {
  const turn = Math.max(-1, Math.min(x, 1))
  return {
    x: turn * 15.5,
    y: Math.max(-1, Math.min(y, 1)) * 7,
    spread: 1 - 0.19 * turn ** 2,
    left: 1 - 0.29 * clamp(-turn) ** 2,
    right: 1 - 0.29 * clamp(turn) ** 2,
    open: Math.max(0.105, clamp(open)),
  }
}
export function blink(time: number, index: number, privacy: boolean) {
  if (privacy) return 0
  const period = 3.25 + ((index * 1.37) % 2.4)
  const elapsed = (time + index * 1.82) % period
  const remaining = period - elapsed
  const distance = Math.abs(remaining - 0.09)
  const second = index % 4 === 2 ? Math.abs(remaining - 0.39) : 1
  return ease(clamp(Math.min(distance, second) / 0.09))
}

export function heading(frame: WalkFrame) {
  return Math.tanh(4 * Math.sin(frame.yaw))
}

// The writer's left-to-right stroke runs right-to-left on screen.
// Lift the wrist at the end of the line before starting another.
export function penTip(time: number) {
  const phase = (time % 3.2) / 3.2
  const writing = phase < 0.6
  const progress = writing ? phase / 0.6 : 1 - ease((phase - 0.6) / 0.4)
  const lift = writing ? 1.35 * Math.sin(progress * 8 * Math.PI) : -3 * Math.sin(progress * Math.PI)
  return { x: -3 - 10 * progress, y: 24 + 2.1 * progress + lift }
}

function actor(node: SVGGElement, index: number) {
  const find = (key: string) => node.querySelector<SVGGElement>('[data-' + key + ']')
  const all = (key: string) => Array.from(node.querySelectorAll<SVGElement>('[data-' + key + ']'))
  const body = find('body')!,
    eyes = find('face')!,
    [left, right] = all('eye')
  const grip = find('grip'),
    gesture = find('gesture'),
    pointerStick = find('pointer'),
    pencil = find('pencil'),
    forearm = find('forearm')
  const shadow = find('shadow'),
    feet = all('foot')
  const { job, agent } = node.dataset
  const floating = agent === 'ghost'
  // Keep a sliver of face between the outside eye and each earcup.
  const headphones = floating && job === 'type'
  const studying = job === 'note' || job === 'read' || job === 'type'
  const home = Number(node.dataset.look)
  const x = Number(node.dataset.x),
    y = Number(node.dataset.y),
    size = Number(node.dataset.size)
  const seed = index * 2.399
  let horizontal = home,
    vertical = 0
  return (
    time: number,
    dt: number,
    pointer: Point | null,
    privacy: boolean,
    frame?: WalkFrame,
    scale = 1,
  ) => {
    const rhythm = time * (1.88 + 0.13 * (index % 4)) + seed
    const breath = Math.sin(rhythm)
    const glance = Math.tanh(4 * Math.sin(time * 0.94 + seed))
    const dir = frame ? heading(frame) : 0
    const stride = frame?.stride ?? 0
    const height = Math.abs(stride)
    // Only agents close to the cursor put down their work to look up.
    const dx = (pointer?.x ?? x) - x,
      dy = (pointer?.y ?? y) - y
    const distance = Math.hypot(dx, dy)
    const attention = pointer && !privacy ? ease(clamp(1 - (distance - 75) / 185)) : 0
    const focus = Math.max(57, distance)
    const pen = pencil && forearm ? penTip(time) : null
    const across = pen
      ? pen.x / 16
      : frame
        ? dir * 0.74
        : home * 0.82 + glance * (studying ? 0.19 : 0.12)
    const down = pen
      ? 0.81
      : frame
        ? -0.07
        : studying
          ? 0.49 + 0.09 * breath
          : -0.16 + 0.24 * Math.sin(time * 0.71 + seed)
    const influence = attention * (frame ? 0.22 * Math.abs(dir) : 1)
    const response = dt ? 1 - Math.exp(-dt * 10) : 1
    horizontal += (across * (1 - influence) + (dx / focus) * influence - horizontal) * response
    vertical += (down * (1 - influence) + (dy / focus) * influence - vertical) * response
    const pose = face(horizontal, vertical, dt || privacy ? blink(time, index, privacy) : 1)
    const offset = headphones ? pose.x * 0.62 - 2 : pose.x
    // The laptop is stationary while the agent leans over the keyboard.
    const gazeY = job === 'type' ? Math.min(3, pose.y) : pose.y
    move(eyes, `translate(${offset} ${gazeY}) scale(${pose.spread} ${pose.open})`)
    move(left, `translate(-10 0) scale(${pose.left} 1) translate(10 0)`)
    move(right, `translate(10 0) scale(${pose.right} 1) translate(-10 0)`)
    const bob = floating ? 3.4 * breath : 1.05 * breath - height * 3.6
    const turn = 2 * horizontal + 1.6 * Math.sin(rhythm * 0.68) + 3.8 * stride
    move(
      body,
      `translate(${horizontal * 1.7} ${bob}) rotate(${turn}) scale(${1 - breath * 0.009} ${1 + breath * 0.014})`,
    )
    if (shadow) move(shadow, `scale(${0.97 + bob * 0.014} 1)`)
    if (gesture) {
      const wave =
        Math.sin(time * 9 + seed) *
        Math.max(attention, clamp(2.8 * Math.sin(time * 1.36 + seed) - 1.7))
      move(gesture, `rotate(${wave * 19} -42 6)`)
    }
    if (grip)
      move(grip, `translate(${dir * 8} ${breath * 0.95}) rotate(${-turn * 0.63 + 1.8 * glance})`)
    if (pointerStick) {
      // Pause on the idea and the draft, pivoting at the presenter’s wrist.
      const angle = 14 + 31 * Math.tanh(2.8 * Math.sin(1.1 * time - 1))
      move(pointerStick, `rotate(${angle} 55 -6)`)
    }
    if (pen && pencil && forearm) {
      const { x, y } = pen
      move(pencil, `translate(${x} ${y})`)
      forearm.setAttribute('d', `M28 7Q38 27 ${x + 15} ${y - 8}`)
    }
    for (const [i, foot] of feet.entries()) {
      const side = i === 0 ? -1 : 1
      const step = frame?.feet[i]
      if (step) {
        const shift = step.x / (scale * size) - side * 5 * Math.abs(dir)
        const lift = step.y / (scale * size) - step.lift * 9
        move(foot, `translate(${shift} ${lift}) rotate(${step.pitch * 0.55} 0 45)`)
      } else if (!shadow) {
        move(foot, `rotate(${side * 9 * Math.sin(rhythm * 1.34)} 0 23)`)
      }
    }
  }
}

export function animateScene(svg: SVGSVGElement, portrait: boolean) {
  let sequence = 0
  const groups = Array.from(svg.querySelectorAll<SVGGElement>('[data-station]'), (root) => ({
    root,
    actors: Array.from(root.querySelectorAll<SVGGElement>('[data-agent]'), (node) =>
      actor(node, sequence++),
    ),
    steam: root.querySelector<SVGElement>('[data-steam]'),
    music: root.querySelector<SVGElement>('[data-music]'),
    dots: Array.from(root.querySelectorAll<SVGElement>('[data-bubble] circle')),
  }))
  function layout(plan: Layout) {
    const active = groups.flatMap(({ root, actors, steam, music, dots }) => {
      const station = plan[root.dataset.station!]
      root.style.display = station ? '' : 'none'
      if (!station) return []
      const travel = station.route && walk(station.route, station.scale)
      const scale = station.scale
      return [
        (t: number, dt: number, pointer: Point | null, privacy: boolean) => {
          const frame = travel?.(dt)
          const pos = frame ?? station
          if (!portrait) move(root, `translate(${pos.x} ${pos.y}) scale(${scale})`)
          const target = pointer
            ? { x: (pointer.x - pos.x) / scale, y: (pointer.y - pos.y) / scale }
            : null
          for (const act of actors) act(t, dt, target, privacy, frame, scale)
          if (steam) {
            const progress = (t / 2.4 + 0.27) % 1
            move(steam, `translate(${Math.sin(t * 3)} ${-11 * progress})`)
            steam.style.opacity = String(Math.sin(progress * Math.PI))
          }
          if (music)
            move(
              music,
              `translate(${44 + 3 * Math.sin(t * 2)} ${-55 + 5 * Math.cos(t * 2)}) rotate(${9 * Math.sin(t * 2)})`,
            )
          dots.forEach((dot, i) =>
            move(dot, `translate(0 ${-3 * Math.max(0, Math.sin(t * 4 - i * 1.2))})`),
          )
        },
      ]
    })
    return (t: number, dt: number, pointer: Point | null, privacy: boolean) => {
      for (const tick of active) tick(t, dt, pointer, privacy)
    }
  }
  return layout
}
