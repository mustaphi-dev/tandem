import './yours.css'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import claude from '@lobehub/icons-static-svg/icons/claude.svg'
import gpt from '@lobehub/icons-static-svg/icons/openai.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek.svg'
import grok from '@lobehub/icons-static-svg/icons/grok.svg'
import mistral from '@lobehub/icons-static-svg/icons/mistral.svg'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Bot } from '../Bot'
import { motionOn, useMotion, useScroll, useSeen } from '../motion.ts'
import { tools } from '../tools.ts'

const vars = (v: Record<string, string | number>) => v as CSSProperties
const mod = (a: number, n: number) => ((a % n) + n) % n
/** How far a card has come into view, 0 to 1, by the page and by the row: whichever has further to go. */
const shown = (progress: number, box: DOMRect) => Math.min(progress, (1.3 * (innerWidth - box.left)) / innerWidth)

/** A dark panel holding one paper object, with its words underneath. Turns its object a little towards the mouse, or with the scroll on touch. */
function Panel({ name, title, text, children }: { name: string; title: string; text: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const aim = (x: number, y: number) => {
    ref.current!.style.setProperty('--x', x.toFixed(3))
    ref.current!.style.setProperty('--y', y.toFixed(3))
  }
  useScroll(ref, (progress) => {
    if (motionOn() && matchMedia('(hover: none)').matches) aim(progress * 2 - 1, 1 - progress * 2)
  })
  function follow(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !motionOn()) return
    const box = ref.current!.getBoundingClientRect()
    aim(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1)
  }
  return (
    <li className={'yours-card yours-' + name}>
      <div className="yours-panel" ref={ref} onPointerMove={follow} onPointerLeave={(e) => e.pointerType === 'mouse' && aim(0, 0)}>
        <div className="yours-scene">
          <div className="yours-tilt">{children}</div>
        </div>
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </li>
  )
}
// The board's cut edge: the same outline repeated backwards, in one flat tone.
const Rim = ({ layers }: { layers: number }) =>
  Array.from({ length: layers }, (_, i) => <i key={i} className="yours-rim" style={vars({ '--z': (i + 1) / layers })} />)

// What each one is doing for the dinner while its card is in front.
const cards: [name: string, logo: string, doing: string, edge: string][] = [
  ['Claude', claude, 'Writing the menu', 'var(--cloud)'],
  ['GPT', gpt, 'Pricing the shopping', 'var(--triangle)'],
  ['Gemini', gemini, 'Timing the oven', 'var(--ghost)'],
  ['DeepSeek', deepseek, 'Checking the plan', 'var(--hexagon)'],
  ['Grok', grok, 'Arguing for the pie', 'var(--circle)'],
  ['Mistral', mistral, 'Choosing the wine', 'var(--thread)'],
]
function Deck() {
  const ref = useRef<HTMLUListElement>(null)
  const [picked, setPicked] = useState(0)
  const [passed, setPassed] = useState(0)
  // The cards fan out as they come into view. Then scrolling deals them, down the page or along the row.
  useScroll(ref, (progress) => {
    const t = motionOn() ? Math.min(1, Math.max(0, (progress - 0.14) / 0.28)) : 1
    ref.current!.style.setProperty('--open', (1 - (1 - t) ** 3).toFixed(4))
    if (!motionOn()) return
    const along = ref.current!.closest('.yours-row')!.scrollLeft / ref.current!.closest('li')!.offsetWidth
    setPassed(Math.max(progress < 0.48 ? 0 : progress < 0.64 ? 1 : 2, along < 0.1 ? 0 : along < 0.35 ? 1 : 2))
  })
  const turn = picked + passed
  return (
    <ul className="yours-deck" ref={ref} style={vars({ '--yours-turn': turn })}>
      {cards.map(([name, logo, doing, edge], i) => {
        const behind = mod(i - turn, cards.length)
        return (
          <li key={name} className="yours-slab" style={vars({ '--i': i, '--edge': edge })}>
            <Rim layers={6} />
            <button
              className="yours-face"
              aria-pressed={!behind}
              onClick={() => setPicked(picked + behind)}
              // One card is always on its way out of sight, so the keyboard brings its card to the front.
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && setPicked(picked + behind)}
            >
              <span className="yours-logo" style={vars({ '--logo': `url("${logo}")` })} />
              <span className="yours-name">{name}</span>
              <span className="yours-get">{behind ? 'Ready' : 'Running'}</span>
              <span className="yours-how">{doing}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Each tool is a paper tile on a string, and the bot holds the strings. Tap one and it sends something down.
function Strings() {
  const ref = useRef<HTMLDivElement>(null)
  const [sent, setSent] = useState({ from: 1, times: 0 })
  const string = ({ x, y }: { x: number; y: number }) => `M${x} ${y}C${x} ${y + 9} 0 ${y + 9} 0 9`
  // The tiles rise out of the bot as the page scrolls.
  useScroll(ref, (progress, box) => {
    const t = motionOn() ? Math.min(1, Math.max(0, (shown(progress, box) - 0.14) / 0.3)) : 1
    const up = 1 - (1 - t) ** 3
    ref.current!.style.setProperty('--up', up.toFixed(4))
    ref.current!.querySelectorAll(':scope > svg:first-child path').forEach((path, i) => {
      const { x, y } = tools[i]
      path.setAttribute('d', string({ x: x * up, y: 9 + (y - 9) * up }))
    })
  })
  const { x } = tools[sent.from]
  return (
    <div className="yours-strings" ref={ref}>
      <svg viewBox="-20 -20 40 40" aria-hidden="true">
        {tools.map((tool) => (
          <path key={tool.name} d={string(tool)} />
        ))}
        {!!sent.times && <circle key={sent.times} r={0.6} style={{ offsetPath: `path('${string(tools[sent.from])}')` }} />}
      </svg>
      <ul>
        {tools.map(({ name, mark, ...at }, i) => (
          <li key={name} className="yours-slab yours-tile" style={vars({ '--tx': at.x, '--ty': at.y, '--turn': at.turn + 'deg' })}>
            <Rim layers={5} />
            <button className="yours-face" onClick={() => setSent({ from: i, times: sent.times + 1 })}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={mark} />
              </svg>
              {name}
            </button>
          </li>
        ))}
      </ul>
      <Bot className="yours-holder" kind="cloud" look={[x / 14, -0.9]} track={false} />
    </div>
  )
}

// Drawn in the envelope's own units: 340 wide, its middle at 0,0.
function Invitation() {
  const ref = useRef<HTMLDivElement>(null)
  const thread = useRef<SVGPathElement>(null)
  // The card slides out as the page scrolls, and pays out the thread behind it.
  const draw = (tucked: number) => {
    ref.current!.style.setProperty('--tucked', tucked.toFixed(4))
    const y = -64 + tucked * 90
    thread.current!.setAttribute('d', `M34 ${y}C130 ${y - 34} 150 62 42 56`)
  }
  useEffect(() => draw(0), [])
  useScroll(ref, (progress, box) => {
    const t = motionOn() ? Math.min(1, Math.max(0, (shown(progress, box) - 0.16) / 0.32)) : 1
    draw((1 - t) ** 2)
  })
  return (
    <>
      <Bot className="yours-mine" kind="circle" look={[-0.5, -0.2]} track={false} />
      <div className="yours-envelope" ref={ref}>
        <svg className="yours-back" viewBox="-170 -120 340 240" aria-hidden="true">
          <path d="M-170-120 0-262 170-120V120H-170Z" />
          <path className="yours-grain" d="M-170-120 0-262 170-120V120H-170Z" />
        </svg>
        <div className="yours-slab yours-invite">
          <Rim layers={5} />
          <div className="yours-face">
            <b>Dinner for twelve</b>
            <span>Saturday 13 March</span>
            <strong>You</strong>
          </div>
        </div>
        <svg className="yours-pocket" viewBox="-170 -120 340 240" aria-hidden="true">
          <path className="yours-side" d="M-170-120 10 20-170 120ZM170-120-10 20 170 120Z" />
          <path className="yours-cut" d="M-170 120-14-4Q0-15 14-4L170 120Z" />
          <path className="yours-front" d="M-170 125-14 1Q0-10 14 1L170 125V120H-170Z" />
          <path className="yours-grain" d="M-170-120 0 12 170-120V120H-170Z" />
        </svg>
        <b className="yours-guest">Sam</b>
        <svg className="yours-thread" viewBox="-170 -120 340 240" aria-hidden="true">
          <path ref={thread} />
        </svg>
      </div>
      <Bot className="yours-theirs" kind="hexagon" look={[0.5, -0.8]} track={false} />
    </>
  )
}

const pin = [2, 7, 0, 4]
const shut = [5, 3, 8, 1]
function Lock() {
  const ref = useRef<HTMLDivElement>(null)
  const grabbed = useRef<{ y: number; from: number; moved: boolean } | null>(null)
  const arrived = useRef(!motionOn())
  // Each wheel counts on past 9, so it always rolls the way it was pushed.
  const [wheels, setWheels] = useState(arrived.current ? shut : pin)
  const [said, setSaid] = useState('')
  const open = pin.every((n, i) => n === mod(wheels[i], 10))
  const rollTo = (code: number[]) => setWheels((now) => now.map((n, i) => n + 10 + mod(code[i] - n, 10)))
  const turn = (i: number, to: number) => setWheels((now) => now.map((n, j) => (i === j ? to : n)))
  useScroll(ref, (progress) => {
    if (arrived.current || progress < 0.34) return
    arrived.current = true
    rollTo(shut)
  })
  function key(e: KeyboardEvent, i: number) {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    turn(i, wheels[i] + step)
  }
  function drag(e: PointerEvent<HTMLElement>, i: number) {
    const held = grabbed.current
    if (!held) return
    const steps = Math.round((held.y - e.clientY) / (e.currentTarget.offsetHeight / 3))
    if (!steps && !held.moved) return
    held.moved = true
    turn(i, held.from + steps)
  }
  function release(e: PointerEvent<HTMLElement>, i: number) {
    const box = e.currentTarget.getBoundingClientRect()
    if (grabbed.current && !grabbed.current.moved) turn(i, wheels[i] + (e.clientY < box.top + box.height / 2 ? -1 : 1))
    grabbed.current = null
  }
  return (
    <div className="yours-lock" ref={ref} data-open={open || undefined}>
      <Bot className="yours-private" kind="ghost" look={open ? [-0.3, 0.2] : [0.3, -0.9]} track={false} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <svg key={i} className="yours-shackle" style={vars({ '--layer': i })} viewBox="0 0 240 240" aria-hidden="true">
          <path d="M30 240V110A90 90 0 0 1 210 110V240" />
        </svg>
      ))}
      <div className="yours-slab">
        <Rim layers={12} />
        <div className="yours-face">
          <div className="yours-wheels" role="group" aria-label="PIN">
            {wheels.map((n, i) => (
              <div
                key={i}
                className="yours-window"
                role="spinbutton"
                tabIndex={0}
                aria-label={'Digit ' + (i + 1)}
                aria-valuenow={mod(n, 10)}
                aria-valuemin={0}
                aria-valuemax={9}
                onKeyDown={(e) => key(e, i)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  grabbed.current = { y: e.clientY, from: n, moved: false }
                }}
                onPointerMove={(e) => drag(e, i)}
                onPointerUp={(e) => release(e, i)}
                onPointerCancel={() => void (grabbed.current = null)}
              >
                <div className="yours-wheel" style={vars({ '--n': n, '--i': i })}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <span key={d} style={vars({ '--d': d })}>{d}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            className="button yours-key"
            onClick={() => {
              arrived.current = true
              rollTo(open ? shut : pin)
              setSaid(open ? 'Locked. The session is hidden.' : 'Unlocked. The session is back.')
            }}
          >
            {open ? 'Lock it' : 'Enter the PIN'}
          </button>
        </div>
      </div>
      <p className="sr" role="status">{said}</p>
    </div>
  )
}

/**
 * A row of cards that the page's own scrolling moves sideways. The page holds still on it until the last card shows, then
 * goes on. Your message runs along the thread below, to show how far you are. Where the row doesn't fit the window, or
 * motion is off, the page doesn't hold and the row scrolls sideways by hand.
 */
function Reel({ children }: { children: ReactNode }) {
  const reel = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLUListElement>(null)
  // Where the page last put the row. Any other place is the visitor's doing: a swipe, or the keyboard.
  const put = useRef(0)
  const motion = useMotion()
  const [end, setEnd] = useState({ first: true, last: false })
  const far = () => row.current!.scrollWidth - row.current!.clientWidth
  const holds = () => 'holds' in reel.current!.dataset
  /** Page pixels for each pixel the row moves. A short way takes most of a window's scrolling, so it doesn't flash past. */
  const pace = () => Math.max(1, (document.documentElement.clientHeight * 0.9) / far())
  /** How far the page has scrolled since it reached the row. Below 0 before that. */
  const gone = () => parseFloat(getComputedStyle(stage.current!).top) - reel.current!.getBoundingClientRect().top
  const scrollPage = (to: number, behavior: ScrollBehavior) => scrollBy({ top: to - gone(), behavior })

  useEffect(() => {
    const [box, held, list] = [reel.current!, stage.current!, row.current!]
    let frame = 0
    function follow() {
      frame = 0
      if (!holds()) return
      const at = gone()
      // Before and after the hold, a sideways swipe has nothing to move.
      list.style.overflowX = at >= 0 && at <= box.offsetHeight - held.offsetHeight ? '' : 'hidden'
      put.current = Math.min(far(), Math.max(0, at / pace()))
      if (Math.abs(list.scrollLeft - put.current) >= 1) list.scrollLeft = put.current
    }
    function measure() {
      const room = document.documentElement.clientHeight - 64 // the bar at the top
      const fits = motion && far() > 0 && held.offsetHeight <= room
      box.toggleAttribute('data-holds', fits)
      box.style.setProperty('--far', (fits ? far() * pace() : 0) + 'px')
      held.style.top = 64 + Math.max(0, room - held.offsetHeight) / 2 + 'px'
      if (!fits) list.style.overflowX = ''
      follow()
    }
    const ask = () => void (frame ||= requestAnimationFrame(follow))
    const observer = new ResizeObserver(measure)
    observer.observe(held)
    addEventListener('resize', measure)
    addEventListener('scroll', ask, { passive: true })
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      removeEventListener('resize', measure)
      removeEventListener('scroll', ask)
    }
  }, [motion])

  function moved() {
    const { scrollLeft } = row.current!
    reel.current!.style.setProperty('--along', String(far() > 0 ? Math.min(1, Math.max(0, scrollLeft / far())) : 0))
    const [first, last] = [scrollLeft < 2, scrollLeft > far() - 2]
    setEnd((was) => (was.first === first && was.last === last ? was : { first, last }))
    if (!holds() || Math.abs(scrollLeft - put.current) < 2) return
    put.current = scrollLeft
    scrollPage(scrollLeft * pace(), 'instant')
  }
  function go(way: 1 | -1) {
    const list = row.current!
    const cards = Array.from(list.children) as HTMLElement[]
    const stops = cards.map((card) => Math.min(far(), card.offsetLeft - cards[0].offsetLeft))
    const next = way > 0 ? stops.find((x) => x > list.scrollLeft + 8) : stops.findLast((x) => x < list.scrollLeft - 8)
    if (next === undefined) return
    if (holds()) scrollPage(next * pace(), 'smooth')
    else list.scrollTo({ left: next, behavior: motionOn() ? 'smooth' : 'instant' })
  }
  return (
    <div className="yours-reel" ref={reel}>
      <i className="yours-in" data-thread-in="" />
      <div className="yours-stage" ref={stage}>
        <ul className="yours-row" ref={row} onScroll={moved}>
          {children}
        </ul>
        <div className="yours-along">
          <button aria-label="Previous" aria-disabled={end.first} onClick={() => go(-1)}>
            <ArrowLeft size={20} strokeWidth={2} aria-hidden />
          </button>
          <button aria-label="Next" aria-disabled={end.last} onClick={() => go(1)}>
            <ArrowRight size={20} strokeWidth={2} aria-hidden />
          </button>
          <div className="yours-track" aria-hidden="true">
            <i />
            <span data-thread-out="" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Yours() {
  const head = useSeen<HTMLDivElement>()
  return (
    <section className="section yours" aria-labelledby="yours-title">
      <div className="rise" ref={head}>
        <h2 className="title" id="yours-title">
          You hold the keys. <span>They come when invited.</span>
        </h2>
      </div>
      <Reel>
        <Panel
          name="models"
          title="Run the AIs you like"
          text="Several run free from your first message. Add the rest with an OpenRouter account or your own API key."
        >
          <Deck />
        </Panel>
        <Panel
          name="tools"
          title="Connect your tools"
          text="Pick files from Google Drive, read and save in Notion, and read your code on GitHub. More are on the way."
        >
          <Strings />
        </Panel>
        <Panel
          name="people"
          title="Invite people"
          text="Send them a link. Everyone uses their own models and their own allowance, never yours."
        >
          <Invitation />
        </Panel>
        <Panel
          name="pin"
          title="Lock what’s private"
          text="Put a 4-digit PIN on a session. It leaves search, Files and backups until you enter it."
        >
          <Lock />
        </Panel>
      </Reel>
    </section>
  )
}
