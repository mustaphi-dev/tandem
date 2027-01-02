import './modes.css'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { BotShape, type Eyes, type Kind } from '../Bot'
import { useMotion, useScroll, useSeen } from '../motion.ts'

/** Steps through a loop of beats, each lasting its number of milliseconds. Holds its pose when not playing. */
function useBeat(times: number[], still: number, playing: boolean) {
  const motion = useMotion()
  const [beat, setBeat] = useState(0)
  const time = times[beat]
  useEffect(() => {
    if (!motion || !playing) return
    const timer = setTimeout(() => setBeat((beat + 1) % times.length), time)
    return () => clearTimeout(timer)
  }, [motion, playing, beat, time, times.length])
  return motion ? beat : still
}

const at = (x: number, y: number, scale = 1, turn = 0, more?: CSSProperties): CSSProperties => ({
  transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`,
  ...more,
})

/** A piece of cut paper: a flat shape with the same grain as the bots. */
function Cut({ d, fill = '#070708' }: { d: string; fill?: string }) {
  return (
    <>
      <path d={d} style={{ fill }} />
      <path d={d} fill="url(#grain)" />
    </>
  )
}
const block = (w: number, h: number, r = 8) =>
  `M${-w / 2 + r} ${-h / 2}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`

type ActorProps = {
  kind: Kind
  x: number
  y: number
  scale: number
  lean?: number
  /** A one-off move, from modes.css. */
  act?: string | false
  look: [number, number]
  eyes?: Eyes
  style?: CSSProperties
}
function Actor({ kind, x, y, scale, lean = 0, act, look, eyes, style }: ActorProps) {
  return (
    <g className="modes-go" style={at(x, y, scale, lean, style)}>
      <g className={'modes-act ' + (act ? 'is-' + act : '')}>
        <BotShape kind={kind} look={look} eyes={eyes} track={false} />
      </g>
    </g>
  )
}

type SceneProps = { playing: boolean }

const layers = [
  { kind: 'ghost', turn: 5, w: 120, h: 80, y: 336, from: [320, 112], fill: '#070708', drips: 4 },
  { kind: 'circle', turn: 1, w: 232, h: 96, y: 514, from: [98, 268], fill: 'var(--circle)', drips: 6 },
  { kind: 'hexagon', turn: 3, w: 176, h: 90, y: 421, from: [552, 272], fill: 'var(--hexagon)', drips: 5 },
] as const
function Cocreate({ playing }: SceneProps) {
  const beat = useBeat([350, 420, 760, 420, 760, 640, 420, 2000, 480, 200], 7, playing)
  const party = beat === 7
  const eyes = party ? 'happy' : 'open'
  return (
    <>
      {/* Always there, watching over the cake until its own turn. */}
      <Actor kind="ghost" x={320} y={party ? 224 : beat === 5 || beat === 6 ? 340 : 296} scale={1.85} eyes={eyes}
        act={party && 'cheer'} style={{ transition: 'transform .6s var(--spring)' }}
        look={beat === 1 ? [-1, 0.3] : beat === 3 ? [1, 0.3] : beat === 5 ? [0, -1] : party ? [0, -0.3] : [0, 0.7]} />
      <Actor kind="circle" x={50} y={470} scale={1.75} lean={party ? 6 : 0} eyes={eyes}
        act={beat === 2 ? 'hop' : party && 'cheer'} look={beat === 1 ? [0.5, -1] : beat > 4 ? [0.9, -0.8] : [0.9, 0]} />
      <Actor kind="hexagon" x={598} y={478} scale={1.72} lean={party ? -6 : 0} eyes={eyes}
        act={beat === 4 ? 'hop' : party && 'cheer'} look={beat === 3 ? [-0.5, -1] : beat > 4 ? [-0.9, -0.8] : [-0.9, 0]} />
      <g className="modes-go" style={at(0, beat > 7 ? 480 : 0, 1, 0, beat === 8 ? { transition: 'transform .45s cubic-bezier(.6,-.3,.8,.5)' } : {})}>
        <g className={'modes-act modes-cake ' + (beat === 3 || beat === 5 || party ? 'is-land' : '')}>
          <g style={at(320, 572)}>
            <Cut d="M-26 0H26C26 60 40 80 70 130H-70C-40 80-26 60-26 0Z" />
            <Cut d={block(276, 20, 10)} />
          </g>
          {layers.map(({ kind, turn, w, h, y, from, fill, drips }) => {
            const ghost = kind === 'ghost'
            // Held up on one beat, on its way the next.
            const placed = beat > turn
            const shown = beat >= turn && beat < 9
            return (
              <g key={kind} className="modes-go"
                style={at(placed ? 320 : from[0], placed ? y : from[1], shown ? 1 : 0, 0, {
                  transition: beat > 8 ? 'none' : !placed ? undefined
                    : ghost ? 'transform .4s cubic-bezier(.6,-.3,.8,.6)' : 'transform .58s .17s cubic-bezier(.4,.2,.7,.9)',
                })}>
                <g className={!ghost && beat === turn + 1 ? 'modes-arc' : ''}>
                  <Cut d={block(w, h)} fill={fill} />
                  <Cut fill="var(--paper)"
                    d={`M${-w / 2} ${14 - h / 2}v-6q0-8 8-8h${w - 16}q8 0 8 8v6${`a${w / drips / 2} ${w / drips / 2} 0 0 1 ${-w / drips} 0`.repeat(drips)}z`} />
                  {ghost && (
                    <g style={at(0, -h / 2 - 19)}>
                      <Cut d="M0-22A22 22 0 0 1 0 22A22 22 0 0 1 0-22Z" fill="var(--hexagon)" />
                      <path d="M0-16Q2-40 20-46" className="modes-stem" />
                    </g>
                  )}
                </g>
              </g>
            )
          })}
        </g>
      </g>
    </>
  )
}

// The three answers from the first question, standing on the table. About 160 wide, 0,0 at the base.
const roast = (
  <>
    <Cut d="M34-34 52-62A11 11 0 0 1 64-78 11 11 0 0 1 78-64 11 11 0 0 1 68-52L58-20Z" />
    <Cut d="M-76 0C-86-52-44-88 0-83C26-80 38-84 52-66C70-44 70-18 66 0Z" fill="var(--hexagon)" />
    <path d="M-44-28C-30-54 0-54 12-32M28-60C16-44 20-24 38-16" className="modes-stem" />
  </>
)
const pie = (
  <>
    <Cut d="M-74-40C-66-84-34-100 0-100S66-84 74-40Z" fill="var(--hexagon)" />
    <Cut d="M-26-64C-26-98 26-98 26-64ZM-9-60H9V-46H-9Z" fill="var(--paper)" />
    <Cut d={`M-82-44H82${'a10.25 10.25 0 0 1-20.5 0'.repeat(8)}ZM-74-40H74L58 0H-58Z`} fill="var(--triangle)" />
  </>
)
const lasagne = (
  <>
    <Cut d="M-66-96H66V-20H-66Z" fill="var(--hexagon)" />
    <path d="M-66-72q16.5-14 33 0t33 0 33 0 33 0M-66-50q16.5-14 33 0t33 0 33 0 33 0" className="modes-pasta" />
    <Cut d="M0-94C-34-90-42-112-40-126C-18-126-2-114 0-94ZM0-94C0-112 14-124 36-122C36-106 24-92 0-94Z" fill="var(--triangle)" />
    <Cut d="M-88-36H88V-22H74L68 0H-68L-74-22H-88Z" fill="var(--circle)" />
  </>
)
const cooks: { kind: Kind; x: number; scale: number; look: [number, number]; dish: ReactNode }[] = [
  { kind: 'circle', x: 104, scale: 1.36, look: [0.2, 1], dish: roast },
  { kind: 'triangle', x: 322, scale: 1.34, look: [0, 1], dish: pie },
  { kind: 'hexagon', x: 536, scale: 1.3, look: [-0.3, 1], dish: lasagne },
]
function Parallel({ playing }: SceneProps) {
  const beat = useBeat([2000, 300, 700, 2100, 520], 3, playing)
  const up = beat === 2 || beat === 3
  return (
    <>
      {cooks.map(({ kind, x, scale, look, dish }, i) => (
        <g key={kind} clipPath={`url(#modes-lane-${i})`} style={{ '--i': i } as CSSProperties}>
          <clipPath id={'modes-lane-' + i}>
            <rect x={[-800, 213, 427][i]} y={-800} width={[1013, 214, 1013][i]} height={1500} />
          </clipPath>
          <Actor kind={kind} x={x} y={beat === 1 ? 272 : 254} scale={scale} eyes={beat === 3 ? 'happy' : 'open'}
            act={beat === 0 ? 'work' : up && 'cheer'} look={beat === 3 ? [0, 0] : look} />
          {beat === 0 &&
            ['hexagon', 'triangle', 'circle'].map((color, n) => (
              <g key={n} style={at(x, 500, 1.5)}>
                <g className="modes-scrap" style={{ '--n': n, '--x': (n - 1) * 46 + 'px' } as CSSProperties}>
                  <path d={['M-9 8 0-10 10 7Z', 'M-8-8H8V8H-8Z', 'M-10 5A10 10 0 0 1 10 5Z'][n]} style={{ fill: `var(--${color})` }} />
                </g>
              </g>
            ))}
          <g style={at(x, 584)}>{dish}</g>
          {/* The lid: over the dish while cooking, then tipped like a hat. */}
          <g style={at(x + (up ? [-6, 4, 8][i] : 0), up ? 166 : 584, 1, up ? [-9, 4, 9][i] : 0, {
            transition: `transform ${up ? `.62s ${i * 0.1}s var(--spring)` : '.4s cubic-bezier(.5,0,.8,.6)'}`,
          })}>
            <g className={beat === 0 ? 'modes-jitter' : ''}>
              <Cut d="M-96 0C-96-80-52-116-11-119A15 15 0 1 1 11-119C52-116 96-80 96 0Z" />
            </g>
          </g>
        </g>
      ))}
      <Cut d="M205 48A8 8 0 0 1 221 48V600H205ZM419 48A8 8 0 0 1 435 48V600H419Z" />
    </>
  )
}

// The one oven, which every dish on the plan is waiting for.
const oven = (
  <>
    <Cut d={block(84, 84, 6)} />
    <path d="M-28-28H28" style={{ stroke: 'var(--paper)', strokeWidth: 6 }} />
  </>
)
function Critique({ playing }: SceneProps) {
  const beat = useBeat([800, 800, 300, 620, 700, 480, 620, 1700, 420, 160], 3, playing)
  const torn = beat > 2 && beat < 9
  const fixed = beat > 5
  const party = beat === 7
  const critic = [
    [600, 404, 0],
    [584, 424, -32],
    [624, 416, -8],
    [493, 498, -62],
    [606, 420, -24],
    [604, 418, -20],
    [602, 412, -12],
    [600, 404, 0],
    [600, 404, 0],
    [600, 404, 0],
  ][beat]
  return (
    <>
      <Actor kind="circle" x={beat === 3 ? 156 : 172} y={beat === 3 ? 246 : 234} scale={1.75}
        act={beat === 3 ? 'land' : party && 'cheer'} eyes={party || beat === 0 ? 'happy' : 'open'}
        look={beat === 5 ? [0.6, -1] : beat > 2 && beat < 7 ? [0.8, 0.1] : beat === 1 || beat === 2 ? [1, -0.3] : [0.5, -0.4]} />
      <g className="modes-go"
        style={at(beat === 3 ? 272 : 286, beat > 7 ? 900 : 432, 1, beat === 3 ? -11 : -4, {
          transition: beat === 3 ? 'transform .22s .07s var(--out)' : beat === 8 ? 'transform .4s cubic-bezier(.6,-.3,.8,.5)' : beat === 0 ? 'transform .6s var(--spring)' : undefined,
        })}>
        <g className={'modes-act modes-sheet ' + (party ? 'is-land' : '')}>
          <Cut d={block(256, 320, 6)} fill="var(--paper)" />
          {/* The plan: two chickens and a pie, all waiting for the same oven. */}
          <path d="M-60-112C0-112-10-50 50-50M-60-40C-10-40 0-50 50-50M-60 32C0 32-10-50 50-50" className="modes-thread" />
          <g style={at(-80, -92, 0.46)}>{roast}</g>
          <g style={at(-80, -18, 0.46)}>{roast}</g>
          <g style={at(-80, 54, 0.46)}>{pie}</g>
          <g style={at(54, -50)}>{oven}</g>
          <path d="M-106 96H100M-106 126H30" className="modes-lines" />
          <g style={at(54, -50, torn ? 1 : 0, 0, { transition: torn ? 'transform .1s .07s' : 'none' })}>
            <path d="M-56 2-32-14-36-40-8-26 12-50 20-22 58-30 40 2 54 28 24 24 10 48-8 28-38 40-32 14Z" style={{ fill: 'var(--hexagon)' }} />
          </g>
          {/* The fix: one oven, on the clock. */}
          <g className="modes-go"
            style={at(fixed ? 50 : 72, fixed ? -50 : -366, beat > 4 && beat < 9 ? 1 : 0, fixed ? 5 : -8, {
              transition: beat > 8 ? 'none' : beat === 6 ? 'transform .45s .15s cubic-bezier(.4,.2,.7,.9)' : undefined,
            })}>
            <g className={beat === 6 ? 'modes-arc' : ''}>
              <Cut d={block(128, 118, 6)} fill="var(--circle)" />
              {oven}
              <circle cy={10} r={23} style={{ fill: 'var(--paper)' }} />
              <path d="M0-4V10H11" className="modes-stem" />
            </g>
          </g>
        </g>
      </g>
      <Actor kind="triangle" x={critic[0]} y={critic[1]} scale={1.9} lean={critic[2]} eyes={party ? 'happy' : 'open'}
        act={party ? 'cheer' : (beat === 1 || beat === 2) && 'squint'} look={party ? [-0.6, -0.2] : beat === 3 ? [-0.2, -0.5] : [-1, 0.4]}
        style={{ '--face': -critic[2] * 0.6 + 'deg', ...(beat === 3 && { transition: 'transform .13s cubic-bezier(.5,0,1,.8)' }) } as CSSProperties} />
    </>
  )
}

// The thread the sheet hangs from, and how far along it each bot is waiting.
const route = 'M-80 70C60 20 200 36 322 44S632 64 612 142 450 216 322 216 12 234 30 312 200 400 322 390 600 366 840 420'
const stops = ['18.2%', '47.3%', '76.7%', '100%']
function Handoff({ playing }: SceneProps) {
  const beat = useBeat([450, 700, 950, 700, 950, 700, 1500, 750, 160], 6, playing)
  const stop = beat < 2 ? 0 : beat < 4 ? 1 : beat < 7 ? 2 : beat < 8 ? 3 : 0
  const party = beat === 6
  const eyes = party ? 'happy' : 'open'
  const added = (n: number, x: number, y: number) =>
    at(x, y, beat >= n && beat < 8 ? 1 : 0, 0, { transition: beat > 7 ? 'none' : 'transform .4s .24s var(--spring)' })
  return (
    <>
      <path d={'M-600 150C-400 150-210 116-80 70' + route} className="modes-thread" />
      <Actor kind="circle" x={104} y={156} scale={1.36} act={beat === 1 ? 'give' : party && 'cheer'} eyes={eyes}
        look={stop === 0 ? [0.9, 0.1] : stop === 1 ? [0.9, 0.7] : [0.5, 1]} />
      <Actor kind="cloud" x={566} y={338} scale={1.4} act={beat === 3 ? 'take' : party && 'cheer'} eyes={eyes}
        look={stop === 0 ? [-0.7, -1] : stop === 1 ? [-0.9, 0.1] : [-0.7, 1]} />
      <Actor kind="hexagon" x={104} y={506} scale={1.42} act={beat === 5 ? 'give' : party && 'cheer'} eyes={eyes}
        look={stop === 0 ? [0.5, -1] : stop === 1 ? [0.9, -0.7] : [0.8, 0]} />
      <g style={{
          offsetPath: `path("${route}")`, offsetRotate: '0deg', offsetDistance: stops[stop],
          transition: beat > 7 ? 'none' : `offset-distance ${beat === 7 ? '.7s cubic-bezier(.6,-.2,.9,.6)' : '.88s cubic-bezier(.5,0,.25,1)'}`,
        }}>
        <g className="modes-pop" style={at(0, 0, beat < 8 ? 1 : 0)}>
          <g className={beat === 2 || beat === 4 ? 'modes-swing' : ''}>
            <g style={at(0, 116)}>
              <Cut d={block(176, 222, 6)} fill="var(--paper)" />
              {/* A menu, then its shopping list, then a timetable. */}
              <g style={added(1, 0, -62)}>
                <Cut d={block(148, 70, 4)} fill="var(--circle)" />
                {[roast, roast, pie].map((dish, i) => (
                  <g key={i} style={at(i * 46 - 46, 18, 0.27)}>{dish}</g>
                ))}
              </g>
              <g style={added(3, 0, 8)}>
                <Cut d="M-74-24H-56V-6H-74ZM-74 8H-56V26H-74Z" fill="var(--cloud)" />
                <path d="M-44-15H74M-44 17H46" className="modes-lines" />
              </g>
              <g style={added(5, 0, 74)}>
                <g style={at(-50, 0)}>
                  <Cut d="M0-24A24 24 0 0 1 0 24A24 24 0 0 1 0-24Z" fill="var(--hexagon)" />
                  <path d="M0-14V0H10" className="modes-stem" />
                </g>
                <path d="M-14-9H74M-14 13H40" className="modes-lines" style={{ stroke: 'var(--hexagon)' }} />
              </g>
            </g>
            <Cut d={block(16, 34, 5)} />
          </g>
        </g>
      </g>
    </>
  )
}

const modes = [
  {
    name: 'Co-create',
    line: 'They build on each other’s ideas.',
    text: 'One suggests, the next adds to it, and they refine it together.',
    ask: 'Invent a dessert for twelve that I can make on Friday.',
    field: 'cloud',
    Scene: Cocreate,
  },
  {
    name: 'Parallel',
    line: 'Everyone answers on their own.',
    text: 'You read the answers side by side. If they clash on something that matters, a short card shows you where.',
    ask: 'Three ways to feed twelve for £210.',
    field: 'ghost',
    Scene: Parallel,
  },
  {
    name: 'Critique',
    line: 'One AI drafts. Another pushes back.',
    text: 'The first answer gets challenged, then the main risk gets fixed.',
    ask: 'What could go wrong with this plan?',
    field: 'hexagon',
    Scene: Critique,
  },
  {
    name: 'Handoff',
    line: 'Each one picks up where the last stopped.',
    text: 'The work passes from one AI to the next, and each adds its part.',
    ask: 'Write the menu, then the shopping list, then a timetable for Saturday.',
    field: 'triangle',
    Scene: Handoff,
  },
]

export default function Modes() {
  const head = useSeen<HTMLDivElement>()
  const pile = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(-1)
  useScroll(pile, (_, box) => {
    const cards = Array.from(pile.current!.children) as HTMLElement[]
    // How far each card has slid over the one before it, from 0 to 1.
    const over = cards.map((card) => {
      const { top, height } = card.getBoundingClientRect()
      return Math.min(1, Math.max(0, 1 - (top - (parseFloat(getComputedStyle(card).top) || 0)) / height))
    })
    cards.forEach((card, i) =>
      card.style.setProperty('--under', over.slice(i + 1).reduce((sum, n) => sum + n, 0).toFixed(3)),
    )
    const onScreen = box.top < innerHeight * 0.75 && box.bottom > 0
    setActive(onScreen ? Math.max(0, over.findLastIndex((n) => n > 0.5)) : -1)
  })
  return (
    <section className="section modes">
      <div ref={head} className="rise">
        <h2 className="title">
          You choose how. <span>They work it out together.</span>
        </h2>
      </div>
      <ol ref={pile} className="modes-pile">
        {modes.map(({ name, line, text, ask, field, Scene }, i) => (
          <li key={name} data-thread-in={i ? undefined : 0.78} data-thread-out={i < 3 ? undefined : 0.78} style={{ '--i': i, '--field': `var(--${field})` } as CSSProperties}>
            <article className="modes-card">
              <div className="modes-copy">
                <h3>
                  {name} <span>{line}</span>
                </h3>
                <p>{text}</p>
                <p className="modes-ask">
                  Good for <q>{ask}</q>
                </p>
              </div>
              <div className="modes-field">
                <svg viewBox="0 0 640 620" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
                  {/* In Parallel the field stops early, and the black card beneath becomes the table. */}
                  {['var(--field)', 'url(#grain)'].map((fill) => (
                    <rect key={fill} x={-800} y={-800} width={2240} height={name === 'Parallel' ? 1384 : 1500} style={{ fill }} />
                  ))}
                  <Scene playing={active === i} />
                </svg>
              </div>
            </article>
          </li>
        ))}
      </ol>
    </section>
  )
}
