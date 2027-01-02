import './close.css'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { Bot, BotShape, type Kind } from '../Bot'
import { Mark } from '../Mark'
import { reducedMotion, toggleMotion, useMotion, useScroll } from '../motion.ts'

// Label, where its tab sits (left, middle or right) and who hides behind it. Neighbours never share a
// place, also from last to first, and a bot never has the colour of its folder or the ones beside it.
const folders: [string, 0 | 1 | 2, Kind?][] = [
  ['Mum’s 60th', 2, 'ghost'],
  ['Dinner for twelve', 0],
  ['Lisbon in May', 2, 'circle'],
  ['Cover letter', 1, 'hexagon'],
  ['Shop hours', 0, 'ghost'],
  ['Flat or house?', 2, 'ghost'],
  ['Chapter three', 1, 'triangle'],
  ['Kitchen quotes', 0, 'cloud'],
  ['Speech for Sam', 2, 'circle'],
  ['Job interview', 1, 'ghost'],
]
const colours: Kind[] = ['circle', 'hexagon', 'ghost', 'triangle', 'cloud']
const count = folders.length

function Stack() {
  const stack = useRef<HTMLDivElement>(null)
  const motion = useMotion()
  const [seen, setSeen] = useState(false)
  const [lifted, setLifted] = useState<number | null>(null)
  const [peek, setPeek] = useState<number | null>(4)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.4 })
    observer.observe(stack.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!motion || !seen) return
    let up = true
    let last = -1
    const timer = setInterval(() => {
      up = !up
      if (!up) return setPeek(null)
      // Only folders with room above them, and time left before they reach the top.
      const box = stack.current!.getBoundingClientRect()
      const free = [...stack.current!.querySelectorAll('.close-folder')].flatMap((node, i) => {
        const at = (node.getBoundingClientRect().top - box.top) / box.height
        return at > 0.22 && at < 0.74 && i % count !== last ? [i % count] : []
      })
      last = free[Math.floor(Math.random() * free.length)]
      setPeek(last)
    }, 2100)
    return () => clearInterval(timer)
  }, [motion, seen])

  // A tap has no "leave", so the folder goes back by itself.
  useEffect(() => {
    if (lifted === null || matchMedia('(hover: hover)').matches) return
    const timer = setTimeout(() => setLifted(null), 2200)
    return () => clearTimeout(timer)
  }, [lifted])

  return (
    <div
      ref={stack}
      className="close-stack"
      aria-hidden="true"
      data-thread-in="0.86"
      data-run={seen && lifted === null ? '' : undefined}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setLifted(null)}
    >
      <div className="close-track">
        {/* Two identical rounds: the track moves up by exactly one, then starts again. */}
        {[...folders, ...folders].map(([label, at, bot], i) => {
          const n = i % count
          // Bots come up beside the tab, where the edge is clear.
          const side = at === 0 || (at === 1 && n % 2) ? '86%' : '14%'
          return (
            <div
              key={i}
              className={'close-folder bot-' + colours[n % 5]}
              style={{ '--i': i, '--at': at, '--side': side } as CSSProperties}
              data-lift={lifted === n ? '' : undefined}
              data-peek={peek === n ? '' : undefined}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setLifted(n)}
              onClick={() => setLifted(n)}
            >
              {bot ? (
                <Bot className={'close-peeker is-' + bot} kind={bot} look={[0, -0.2]} track={false} />
              ) : (
                <div className="close-paper">
                  Saturday 13 March
                  <br />
                  Twelve people, £210
                </div>
              )}
              <svg className="close-tab" viewBox="0 0 300 56" preserveAspectRatio="none">
                <path d="M0 60V56C12 56 17 51 21 43L36 14C41 5 48 0 58 0H242C252 0 259 5 264 14L279 43C283 51 288 56 300 56V60Z" />
              </svg>
              <div className="close-body" />
              <span>{label}</span>
            </div>
          )
        })}
      </div>
      <div className="close-out" data-thread-out="0.86" />
    </div>
  )
}

// Kind, place, size and where it looks, from the back to the front. The chat arrives at the circle and runs
// through the others in the hero's order. On a phone they squeeze into two rows, so all five still fit.
type Place = [Kind, number, number, number, [number, number]]
const wide: { box: string; end: [number, number]; thread: string; crew: Place[] } = {
  box: '0 0 1440 420',
  end: [1290, 250],
  thread:
    'M1290 260C1250 90 1110 60 1000 240C940 120 820 100 705 240C670 120 590 60 535 76C475 94 500 170 550 156C610 138 560 20 480 30C410 40 400 120 420 230C360 130 210 130 140 260',
  crew: [
    ['circle', 1290, 322, 1.75, [-0.5, -0.7]],
    ['cloud', 1000, 322, 1.6, [-0.4, -0.6]],
    ['ghost', 705, 300, 1.65, [0.2, -0.8]],
    ['triangle', 420, 312, 1.65, [0.4, -0.5]],
    ['hexagon', 140, 326, 1.7, [0.6, -0.6]],
  ],
}
const narrow: typeof wide = {
  box: '0 0 390 320',
  end: [354, 240],
  thread:
    'M322 240C336 190 344 140 290 125M240 110C222 40 168 50 180 110C186 140 196 160 198 200M190 200C176 150 168 20 138 24C124 26 122 50 126 90M100 110C30 84 14 150 46 220',
  crew: [
    ['triangle', 118, 135, 0.66, [0.3, -0.5]],
    ['cloud', 250, 130, 0.58, [-0.2, -0.6]],
    ['circle', 335, 275, 0.74, [-0.5, -0.7]],
    ['hexagon', 55, 262, 0.74, [0.6, -0.6]],
    ['ghost', 195, 268, 0.74, [0, -0.8]],
  ],
}
const phone = matchMedia('(max-width: 600px)')
const onPhone = (tell: () => void) => {
  phone.addEventListener('change', tell)
  return () => phone.removeEventListener('change', tell)
}

function Crew() {
  const ref = useRef<SVGSVGElement>(null)
  const { box, end, thread, crew } = useSyncExternalStore(onPhone, () => phone.matches) ? narrow : wide
  // They stand up when the page has nothing left to scroll, and sit down again on the way back.
  useScroll(ref, (_, { bottom }) => ref.current!.toggleAttribute('data-up', bottom < innerHeight + 60))
  return (
    <svg ref={ref} className="close-crew" viewBox={box} aria-hidden="true">
      <path className="close-thread" d={thread} />
      <circle data-thread-end="0.5" cx={end[0]} cy={end[1]} r={1} />
      {crew.map(([kind, x, y, size, look], i) => (
        <g key={kind} transform={`translate(${x} ${y}) scale(${size})`}>
          <g className="close-sitter" style={{ '--i': i } as CSSProperties}>
            <BotShape kind={kind} look={look} />
          </g>
        </g>
      ))}
    </svg>
  )
}

export default function Close() {
  const motion = useMotion()
  const [keen, setKeen] = useState(false)
  return (
    <>
      <section className="section close" aria-labelledby="close-title">
        <div className="close-grid">
          <div className="close-card" data-keen={keen ? '' : undefined}>
            <h2 className="title" id="close-title">
              You go first. <span>They’re ready.</span>
            </h2>
            <p>Begin with the included models. They are free, and there is nothing to connect.</p>
            <a
              className="button"
              href="/#signup"
              onPointerEnter={() => setKeen(true)}
              onPointerLeave={() => setKeen(false)}
              onFocus={() => setKeen(true)}
              onBlur={() => setKeen(false)}
            >
              Start a session <ArrowRight size="1.25em" strokeWidth={2} aria-hidden />
            </a>
            <Bot className="close-lean" kind="circle" look={[-0.7, 0]} eyes={keen ? 'happy' : 'open'} track={!keen} />
          </div>
          <Stack />
        </div>
      </section>
      <footer className="close-foot">
        <p className="close-home">
          <Mark />
          Tandem
        </p>
        <nav aria-label="Footer">
          <a href="/privacy.html">Privacy notice</a>
          <a href="/#workspace">Sign in</a>
          {!reducedMotion() && (
            <button type="button" onClick={toggleMotion}>
              {motion ? <Pause size="1.1em" aria-hidden /> : <Play size="1.1em" aria-hidden />}
              {motion ? 'Pause animation' : 'Play animation'}
            </button>
          )}
        </nav>
        <p className="close-owners">
          Claude, GPT, Gemini, DeepSeek, Grok, Mistral, OpenRouter, Google Drive, Notion and GitHub belong to their owners. Tandem isn’t affiliated with or endorsed by them.
        </p>
      </footer>
      <Crew />
    </>
  )
}
