import './yours.css'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import claude from '@lobehub/icons-static-svg/icons/claude.svg'
import gpt from '@lobehub/icons-static-svg/icons/openai.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek.svg'
import grok from '@lobehub/icons-static-svg/icons/grok.svg'
import mistral from '@lobehub/icons-static-svg/icons/mistral.svg'
import { Bot } from '../Bot'
import { motionOn, useScroll, useSeen } from '../motion.ts'

const vars = (v: Record<string, string | number>) => v as CSSProperties
const mod = (a: number, n: number) => ((a % n) + n) % n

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

// Included means free and ready in a new account.
const cards: [name: string, logo: string, included: boolean, edge: string][] = [
  ['Claude', claude, false, 'var(--cloud)'],
  ['GPT', gpt, true, 'var(--triangle)'],
  ['Gemini', gemini, false, 'var(--ghost)'],
  ['DeepSeek', deepseek, true, 'var(--hexagon)'],
  ['Grok', grok, false, 'var(--circle)'],
  ['Mistral', mistral, true, 'var(--thread)'],
]
function Deck() {
  const ref = useRef<HTMLUListElement>(null)
  const [picked, setPicked] = useState(0)
  const [passed, setPassed] = useState(0)
  useScroll(ref, (progress) => {
    if (motionOn()) setPassed(progress < 0.48 ? 0 : progress < 0.64 ? 1 : 2)
  })
  const turn = picked + passed
  return (
    <ul className="yours-deck" ref={ref} style={vars({ '--yours-turn': turn })}>
      {cards.map(([name, logo, included, edge], i) => {
        const behind = mod(i - turn, cards.length)
        return (
          <li key={name} className="yours-slab" style={vars({ '--i': i, '--edge': edge })}>
            <Rim layers={6} />
            <button className="yours-face" aria-pressed={!behind} onClick={() => setPicked(picked + behind)}>
              <span className="yours-logo" style={vars({ '--logo': `url("${logo}")` })} />
              <span className="yours-name">{name}</span>
              <span className="yours-get">{included ? 'Included' : 'Connect'}</span>
              <span className="yours-how">{included ? 'Free in a new account' : 'OpenRouter or your API key'}</span>
            </button>
          </li>
        )
      })}
    </ul>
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
  useScroll(ref, (progress) => {
    const t = motionOn() ? Math.min(1, Math.max(0, (progress - 0.16) / 0.32)) : 1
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

export default function Yours() {
  const head = useSeen<HTMLDivElement>()
  return (
    <section className="section yours" aria-labelledby="yours-title">
      <div className="rise" ref={head}>
        <h2 className="title" id="yours-title">
          You hold the keys. <span>They come when invited.</span>
        </h2>
      </div>
      <ul className="yours-row">
        <Panel
          name="models"
          title="Bring in the AIs"
          text="Three are included, free from your first message. Add Claude, Gemini, Grok and more with an OpenRouter account or your own API key."
        >
          <Deck />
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
          <svg className="yours-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M50 0V45M70 80C70 92 90 86 90 100" />
          </svg>
          <i className="yours-in" data-thread-in="" />
          <i className="yours-out" data-thread-out="" />
          <Lock />
        </Panel>
      </ul>
    </section>
  )
}
