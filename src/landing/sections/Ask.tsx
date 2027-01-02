import './ask.css'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowUp } from 'lucide-react'
import { Bot, names, type Kind } from '../Bot'
import { useMotion, useSeen } from '../motion.ts'

const crew = ['circle', 'hexagon', 'triangle'] as const
type Crew = (typeof crew)[number]
const roles: Record<Crew, string> = { circle: 'planner', hexagon: 'editor', triangle: 'critic' }
type Answer = [lead: string, why: string]
type Round = {
  pick: string
  question: string
  answers: Record<Crew, Answer>
  conflict: string
  sides: [Crew[], string][]
  settled: Answer
}
const rounds: Round[] = [
  {
    pick: 'Dinner',
    question: 'Dinner for twelve, two of them vegetarian. £210 and one oven. What do I cook?',
    answers: {
      circle: [
        'Three roast chickens.',
        'They cost £36, so £174 is left for everything else. In the oven at five, potatoes underneath, on the table by seven.',
      ],
      hexagon: [
        'Two lasagnes, made the day before.',
        'One beef, one mushroom. One oven can’t roast for twelve and keep to time, so do the work on Friday. On Saturday both go in to warm for 40 minutes, and you get to sit down.',
      ],
      triangle: [
        'Mushroom pies. Forget the chicken.',
        'Three birds and the potatoes won’t fit. And two of your twelve won’t touch them. Two big pies, £36.',
      ],
    },
    conflict: 'Can one oven roast for twelve?',
    sides: [
      [['circle'], 'Yes. Three chickens fit.'],
      [['hexagon', 'triangle'], 'No. Not with the potatoes.'],
    ],
    settled: [
      'Two roast chickens and a mushroom pie.',
      'Two birds fit with the potatoes, three don’t. The pie bakes while they rest, so the two who don’t eat meat get a proper main as well. It comes to £42 of your £210.',
    ],
  },
  {
    pick: 'A trip',
    question: 'We have £1,500 and a week in May. Where should two of us go?',
    answers: {
      circle: [
        'Lisbon, for the sun.',
        'Flights for two £260, seven nights £700, and £70 a day to spend. That’s £1,450. You can walk everywhere, and the beach is a train ride away.',
      ],
      hexagon: [
        'Cornwall, by train. Skip the airport.',
        'Two returns cost about £240 and a cottage in St Ives £840. That leaves £60 a day, which buys a lot of fish and chips. Your week starts when you sit down on the train. Pack a coat.',
      ],
      triangle: ['Kraków. Keep the change.', 'Flights £200, seven nights £420, £50 a day. That’s £970, so £530 stays in your pocket.'],
    },
    conflict: 'Is it worth flying?',
    sides: [
      [['circle', 'triangle'], 'Yes. Your money goes further.'],
      [['hexagon'], 'No. The airport eats your holiday.'],
    ],
    settled: [
      'Fly, and make it Lisbon.',
      'Lisbon and Cornwall cost almost the same, £1,450 against £1,500, and Lisbon is far more likely to be warm in May. If you don’t mind rain, take the train.',
    ],
  },
  {
    pick: 'A job',
    question: 'One job pays £6,000 more. I’d enjoy the other one. Which do I take?',
    answers: {
      circle: [
        'The money, for two years.',
        'After tax, £6,000 is about £360 a month. Over two years that’s £8,640 in the bank. Then leave for work you love, with savings behind you.',
      ],
      hexagon: [
        'The one you’d enjoy. You’ll be there all week.',
        'That’s about 1,700 hours a year. £360 a month won’t make up for dreading Mondays, and people tend to do better at work they like. Say no only if the lower salary won’t cover your bills.',
      ],
      triangle: ['Neither yet. Ask for more.', 'Tell the job you’d enjoy about the other offer. Ask for £3,000 extra. It costs you one email.'],
    },
    conflict: 'Should money decide?',
    sides: [
      [['circle'], 'Yes. Two years sets you up.'],
      [['hexagon', 'triangle'], 'No. Get the job you’d enjoy.'],
    ],
    settled: [
      'Ask for more, then enjoy your job.',
      'One email could close half the gap. If they say no, liking your week still costs you £360 a month. Take the higher salary only if you need that £360 for bills or debt.',
    ],
  },
]

// A round moves through these steps. Each one with a time here leads to the next by itself.
const idle = 0
const typing = 1
const sending = 2
const writing = 3
const differ = 6
const conferring = 7
const settled = 8
const lasts: Partial<Record<number, number>> = { 1: 1000, 2: 850, 3: 1900, 4: 900, 5: 900, 7: 2100 }
// When each bot starts, how long it writes (in ms from the start of writing) and the step that finds it done.
const pace = {
  circle: { start: 0, end: 1900, done: 4 },
  triangle: { start: 500, end: 2800, done: 5 },
  hexagon: { start: 250, end: 3700, done: differ },
} as const

const Words = ({ text, from = 0 }: { text: string; from?: number }) =>
  text.split(' ').map((word, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="ask-word" style={{ '--i': from + i } as CSSProperties}>
        {word}
      </span>
    </Fragment>
  ))
const count = (text: string) => text.split(' ').length

function lookOf(kind: Crew, step: number, rival: Crew): [number, number] {
  if (step < writing) return { circle: [0.9, -0.7], hexagon: [0.7, -0.9], triangle: [0.15, -0.8] }[kind] as [number, number]
  if (step < pace[kind].done) return [0, 1]
  if (step === settled) return { circle: [0.5, 0.9], hexagon: [0, 1], triangle: [-0.3, 1] }[kind] as [number, number]
  if (kind === 'hexagon') return [rival === 'circle' ? -1 : 1, 0.15]
  return kind === 'circle' ? [1, 0.1] : [-0.7, 0.4]
}

export default function Ask() {
  const motion = useMotion()
  const head = useSeen<HTMLHeadingElement>()
  const stage = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [pick, setPick] = useState(0)
  const [at, setStep] = useState(idle)
  const [open, setOpen] = useState<Crew>('circle')
  const [lines, setLines] = useState<string[]>([])
  const step = motion ? at : at < conferring ? differ : settled
  const round = rounds[pick]
  const rival = round.sides.find(([side]) => !side.includes('hexagon'))![0][0]

  useEffect(() => {
    const wait = lasts[step]
    if (!wait) return
    const timer = setTimeout(() => setStep(step + 1), wait)
    return () => clearTimeout(timer)
  }, [step, pick])

  // The first question sends itself once the bots are on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setStep((now) => now || sending)
        observer.disconnect()
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(stage.current!.querySelector('.ask-answers')!)
    return () => observer.disconnect()
  }, [])

  // Threads run between things the layout places, so they are measured from it.
  useLayoutEffect(() => {
    const root = stage.current!
    const observer = new ResizeObserver(() => {
      const origin = root.getBoundingClientRect()
      const middle = (node: Element) => {
        const box = node.getBoundingClientRect()
        return { x: box.left + box.width / 2 - origin.left, y: box.top + box.height / 2 - origin.top }
      }
      const from = { x: middle(root.querySelector('.ask-send')!).x, y: root.querySelector('.ask-field')!.clientHeight }
      const bots = [...root.querySelectorAll('.ask-bot')].map(middle)
      const drops = bots.map(({ x, y }, i) => {
        // Stays high on the way over, so the far thread clears the bot in the middle.
        const fall = y - from.y
        return `M${from.x} ${from.y}C${from.x} ${from.y + fall * 0.4} ${x} ${from.y + (i === 2 ? fall * 0.5 : 0)} ${x} ${y}`
      })
      const links = bots.slice(1).map((b, i) => {
        const a = bots[i]
        const sag = Math.abs(b.x - a.x) * 0.22
        return `M${a.x} ${a.y}C${a.x + (b.x - a.x) * 0.35} ${a.y - sag} ${a.x + (b.x - a.x) * 0.65} ${b.y - sag} ${b.x} ${b.y}`
      })
      setLines([...drops, ...links])
    })
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const choose = (i: number) => {
    setPick(i)
    setStep(typing)
  }
  const settle = () => {
    setStep(conferring)
    strip.current!.focus({ preventScroll: true })
  }
  const small = (kinds: readonly Kind[], eyes?: 'happy') => (
    <span className="ask-small">
      {kinds.map((kind) => (
        <Bot key={kind} kind={kind} eyes={eyes} />
      ))}
    </span>
  )

  return (
    <section className="section ask" id="how" aria-labelledby="ask-title">
      <div className="rise" ref={head}>
        <h2 className="title" id="ask-title">
          You ask once. <span>They all answer.</span>
        </h2>
      </div>
      <div className="ask-stage" data-step={step} ref={stage}>
        <svg className="ask-threads" aria-hidden="true">
          {lines.map((d, i) => (
            <g key={i} className={i < 3 ? 'ask-drop' : 'ask-link'}>
              <path d={d} pathLength={1} />
              <circle r={6} style={{ offsetPath: `path('${d}')`, fill: i < 3 ? 'var(--ink)' : `var(--${crew[(i - 3) * 2]})` }} />
            </g>
          ))}
        </svg>

        <div className="ask-field ask-paper" data-thread-in="">
          <div className="ask-stack">
            {rounds.map(({ question }, i) => (
              <p key={i} className="ask-question" data-on={i === pick || undefined}>
                <Words text={question} />
              </p>
            ))}
          </div>
          <div className="ask-row">
            <div className="ask-picks" role="group" aria-label="Choose a question">
              {rounds.map((r, i) => (
                <button key={i} type="button" aria-pressed={i === pick} onClick={() => choose(i)}>
                  {r.pick}
                </button>
              ))}
            </div>
            <button type="button" className="ask-send" aria-label="Send the question" onClick={() => setStep(sending)}>
              <ArrowUp size="1.6em" strokeWidth={2.2} aria-hidden />
            </button>
          </div>
        </div>

        <ul className="ask-answers">
          {crew.map((kind) => (
            <li key={kind} className={'ask-voice is-' + kind} data-open={kind === open || undefined}>
              <div
                className="ask-bot"
                data-squint={(kind === 'triangle' && step >= pace.triangle.done && step < settled) || undefined}
                data-writing={(step >= writing && step < pace[kind].done) || undefined}>
                <Bot
                  kind={kind}
                  look={lookOf(kind, step, rival)}
                  eyes={step === settled ? 'happy' : 'open'}
                  track={step === idle || step === settled}
                />
              </div>
              <button type="button" className="ask-tab" aria-pressed={kind === open} onClick={() => setOpen(kind)}>
                {names[kind]} <span>{roles[kind]}</span>
              </button>
              <div className="ask-card ask-paper">
                <p className="ask-name">
                  {names[kind]}, {roles[kind]}
                </p>
                <div className="ask-stack">
                  {rounds.map(({ answers }, i) => {
                    const [lead, why] = answers[kind]
                    return (
                      <div
                        key={i}
                        className="ask-answer"
                        data-on={i === pick || undefined}
                        style={
                          {
                            '--start': pace[kind].start + 'ms',
                            '--word': (pace[kind].end - pace[kind].start) / (count(lead) + count(why)) + 'ms',
                          } as CSSProperties
                        }
                      >
                        <h3>
                          <Words text={lead} />
                        </h3>
                        <p>
                          <Words text={why} from={count(lead)} />
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="ask-strip ask-paper ask-stack" data-thread-out="" ref={strip} tabIndex={-1} role="group" aria-label="Where they differ">
          <div className="ask-waiting" data-on={step < differ || undefined}>
            <h3>
              <span>Where they differ</span> They’re still writing.
            </h3>
            <p>When all three have answered, you’ll see what they disagree on.</p>
          </div>
          {rounds.map((r, i) => (
            <div key={i} className="ask-differ" data-on={(i === pick && step >= differ && step < settled) || undefined}>
              <h3>
                <span>Where they differ</span> {r.conflict}
              </h3>
              <ul>
                {r.sides.map(([side, says]) => (
                  <li key={says}>
                    {small(side)}
                    <p>
                      <span className="sr">{side.map((kind) => names[kind]).join(' and ')}: </span>
                      {says}
                    </p>
                  </li>
                ))}
              </ul>
              <button type="button" className="button" onClick={settle} disabled={step === conferring}>
                {step === conferring ? 'Settling' : 'Settle this'}
              </button>
            </div>
          ))}
          {rounds.map((r, i) => (
            <div key={i} className="ask-settled" data-on={(i === pick && step === settled) || undefined}>
              {small(crew, 'happy')}
              <h3>
                <span>Settled</span> {r.settled[0]}
              </h3>
              <p>{r.settled[1]}</p>
            </div>
          ))}
        </div>
        <p className="ask-note">An example conversation, with example prices.</p>
        <p className="sr" aria-live="polite">
          {step === differ && 'All three have answered. Where they differ: ' + round.conflict}
          {step === settled && 'Settled. ' + round.settled.join(' ')}
        </p>
      </div>
    </section>
  )
}
