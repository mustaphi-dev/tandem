import './hero.css'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { BotShape, names, type Kind } from './Bot'
import { useMotion } from './motion.ts'

export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 49 32" aria-hidden="true">
      <path d="M7 25 18 7M30 25 41 7" stroke="currentColor" strokeWidth="14" strokeLinecap="round" />
    </svg>
  )
}

type Point = { x: number; y: number }
// Positions and thread lines follow the owner's artwork (1586 by 992). The last two numbers place the name.
const bots: [Kind, number, number, number, number][] = [
  ['circle', 908.5, 457.5, -26, 116],
  ['cloud', 1148.5, 269, 128, -52],
  ['ghost', 1365.5, 480, 6, 138],
  ['triangle', 1210.5, 718.5, -42, 134],
  ['hexagon', 911, 690, -62, 122],
]
// Each thread runs from one bot to the next, as a start point and its curves.
const threads = [
  [935, 392, 938, 325, 970, 286, 1040, 281],
  [1186, 345, 1200, 420, 1245, 456, 1325, 459],
  [
    1430, 482, 1495, 500, 1518, 565, 1490, 618, 1455, 690, 1400, 656, 1338, 655, 1305, 655, 1275, 665, 1240,
    690,
  ],
  [1150, 790, 1095, 850, 1000, 860, 958, 818, 940, 800, 930, 785, 922, 755],
  [
    970, 732, 1056, 726, 1104, 680, 1086, 625, 1072, 585, 1058, 548, 1072, 512, 1090, 464, 1142, 455, 1162,
    482, 1186, 520, 1140, 571, 1085, 570, 1040, 569, 998, 540, 955, 498,
  ],
]
const points = threads.map((list) =>
  Array.from({ length: list.length / 2 }, (_, i) => ({
    x: list[i * 2],
    y: list[i * 2 + 1],
  })),
)
// A thread follows both of its bots: each point moves by its share of the two.
function line(list: Point[], from: Point, to: Point) {
  const at = list.map((p, i) => {
    const t = i / (list.length - 1)
    return (
      (p.x + from.x * (1 - t) + to.x * t).toFixed(1) + ' ' + (p.y + from.y * (1 - t) + to.y * t).toFixed(1)
    )
  })
  return 'M' + at[0] + 'C' + at.slice(1).join(' ')
}
const travel = 1.15 // seconds on each thread
const pause = 0.45 // seconds inside each bot

function Crew() {
  const svg = useRef<SVGSVGElement>(null)
  const motion = useMotion()
  const held = useRef<{ i: number; start: Point; from: Point } | null>(null)
  const state = useRef(bots.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, hop: 9 })))
  const draw = useRef(() => {})

  useEffect(() => {
    const root = svg.current!
    const groups = Array.from(root.querySelectorAll<SVGGElement>('[data-bot]'))
    const paths = Array.from(root.querySelectorAll<SVGPathElement>('[data-thread]'))
    const dot = root.querySelector<SVGCircleElement>('[data-dot]')!
    const labels = Array.from(root.querySelectorAll<SVGTextElement>('[data-name]'))
    let time = -1.5 // let the threads draw first
    let previous = 0
    let frame = 0
    let visible = true
    draw.current = () => {
      const shift = state.current.map((s, i) => ({
        x: s.x,
        y: s.y + (motion ? Math.sin(time * 1.1 + i * 1.9) * 5 : 0),
      }))
      groups.forEach((group, i) => {
        const { hop } = state.current[i]
        // A short squash as the message lands.
        const squash = Math.exp(-hop * 6) * Math.sin(hop * 17) * 0.13
        group.setAttribute(
          'transform',
          `translate(${bots[i][1] + shift[i].x} ${bots[i][2] + shift[i].y}) scale(${1 + squash} ${1 - squash})`,
        )
      })
      paths.forEach((path, i) =>
        path.setAttribute('d', line(points[i], shift[i], shift[(i + 1) % bots.length])),
      )
      const step = Math.max(0, time) / (travel + pause)
      const i = Math.floor(step) % bots.length
      const t = Math.min(1, ((step % 1) * (travel + pause)) / travel)
      const moving = motion && time > 0 && t < 1
      dot.style.opacity = moving ? '1' : '0'
      if (moving) {
        const eased = t * t * (3 - 2 * t)
        const p = paths[i].getPointAtLength(paths[i].getTotalLength() * eased)
        dot.setAttribute('cx', String(p.x))
        dot.setAttribute('cy', String(p.y))
        dot.style.fill = `var(--${bots[i][0]})`
      }
    }
    let last = -1
    function tick(now: number) {
      const dt = previous ? Math.min(0.04, (now - previous) / 1000) : 0
      previous = now
      time += dt
      const step = Math.max(0, time) / (travel + pause)
      // The message has just arrived: wake the next bot.
      const landed = (step % 1) * (travel + pause) >= travel ? Math.floor(step) : -1
      if (landed >= 0 && landed !== last) {
        last = landed
        const next = (landed + 1) % bots.length
        state.current[next].hop = 0
        // Name the AI that now has the message.
        labels.forEach((label, i) => label.toggleAttribute('data-now', i === next))
        labels[next].setAttribute('data-met', '')
      }
      state.current.forEach((s, i) => {
        s.hop += dt
        if (held.current?.i === i) return
        s.vx += (-150 * s.x - 9 * s.vx) * dt
        s.vy += (-150 * s.y - 9 * s.vy) * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
      })
      draw.current()
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      previous = 0
      if (motion && visible && !document.hidden) frame = requestAnimationFrame(tick)
      else draw.current()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(root)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [motion])

  function toArt(e: PointerEvent): Point {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
  }
  function grab(e: PointerEvent<SVGGElement>, i: number) {
    if (!motion) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = state.current[i]
    held.current = { i, start: toArt(e), from: { x, y } }
  }
  function pull(e: PointerEvent) {
    if (!held.current) return
    const { i, start, from } = held.current
    const at = toArt(e)
    const x = from.x + at.x - start.x
    const y = from.y + at.y - start.y
    // The further it is pulled, the more the thread resists.
    const far = Math.hypot(x, y)
    const give = far ? (170 * (1 - Math.exp(-far / 170))) / far : 0
    Object.assign(state.current[i], { x: x * give, y: y * give, vx: 0, vy: 0 })
  }
  const drop = () => void (held.current = null)

  return (
    <svg ref={svg} className="crew" viewBox="806 158 712 700" aria-hidden="true">
      <rect data-thread-out="" x={1296} y={790} width={12} height={12} fill="none" />
      {points.map((list, i) => (
        <path
          key={i}
          data-thread=""
          className="crew-thread"
          pathLength={1}
          d={line(list, { x: 0, y: 0 }, { x: 0, y: 0 })}
          style={{ '--i': i } as React.CSSProperties}
        />
      ))}
      <circle data-dot="" r={9} style={{ opacity: 0 }} />
      {bots.map(([kind, x, y, nameX, nameY], i) => (
        <g
          key={kind}
          data-bot=""
          transform={`translate(${x} ${y})`}
          onPointerDown={(e) => grab(e, i)}
          onPointerMove={pull}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <text data-name="" className="crew-name" x={nameX} y={nameY}>
            {names[kind]}
          </text>
          <g className="crew-pop" style={{ '--i': i } as React.CSSProperties}>
            <BotShape kind={kind} />
          </g>
        </g>
      ))}
    </svg>
  )
}

export function Hero() {
  const hero = useRef<HTMLDivElement>(null)
  const [past, setPast] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting))
    observer.observe(hero.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="hero" ref={hero}>
      <div className="bar" inert={!past}>
        <a className="nav-home" href="#top" aria-label="Tandem, back to the top">
          <Mark />
          Tandem
        </a>
        <a className="button" href="/#signup">
          Start a session
        </a>
      </div>
      <header className="nav">
        <a className="nav-home" href="#top" aria-label="Tandem, back to the top">
          <Mark />
          Tandem
        </a>
        <a className="nav-signin" href="/#workspace">
          Sign in <ArrowUpRight size="1.2em" strokeWidth={2} aria-hidden />
        </a>
      </header>
      <div className="hero-copy" id="top">
        <h1>
          <span>One chat.</span> <span>Multiple AIs.</span>
        </h1>
        <p>Ask once. Several AIs answer, challenge each other and write up one result you can use.</p>
        <a className="button hero-start" href="/#signup">
          Start a session <ArrowRight size="1.25em" strokeWidth={2} aria-hidden />
        </a>
      </div>
      <Crew />
    </div>
  )
}
