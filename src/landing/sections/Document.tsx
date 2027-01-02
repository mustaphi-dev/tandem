import './document.css'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Bot, names, type Kind } from '../Bot'
import { useScroll, useSeen } from '../motion.ts'

type Change = { by: Kind; role: string; why: string; old: string; now: string; cost?: [number, number] }
// Each total below comes from these prices, so it is right for every mix of accepted and rejected.
const main: Change = {
  by: 'hexagon',
  role: 'editor',
  why: 'as you settled in the chat',
  old: 'Three roast chickens',
  now: 'Two roast chickens and a mushroom pie',
  cost: [36, 42],
}
const wine: Change = {
  by: 'ghost',
  role: 'devil’s advocate',
  why: 'three are driving',
  old: 'Ten bottles of wine',
  now: 'Eight bottles of wine and some elderflower',
  cost: [90, 78],
}
const serving: Change = {
  by: 'cloud',
  role: 'storyteller',
  why: 'so you sit down too',
  old: 'Plate up in the kitchen and carry it through, two at a time.',
  now: 'Put the big dishes in the middle and let everyone help themselves.',
}
const changes = [main, wine, serving]
const rows: (Change | [string, number])[] = [
  ['Bread, olives and two dips', 24],
  main,
  ['Potatoes, greens and a big salad', 30],
  ['Two lemon tarts and cream', 18],
  wine,
]
const kitty = 210

type Choice = 'accepted' | 'rejected'
type Choices = Partial<Record<Kind, Choice>>

/** Old and new wording, one above the other. The one not chosen folds away. */
function Words({ old, now, by, choice }: { old: string; now: string; by: Kind; choice?: Choice }) {
  return (
    <>
      {/* Once decided, neither is a tracked change any more. */}
      <del
        className="document-fold"
        role={choice && 'none'}
        data-shut={choice === 'accepted' || undefined}
        data-kept={choice === 'rejected' || undefined}
      >
        <span>{old}</span>
      </del>
      <ins
        className="document-fold"
        role={choice && 'none'}
        data-shut={choice === 'rejected' || undefined}
        data-line={by}
      >
        <span>
          <mark data-done={choice}>{now}</mark>
        </span>
      </ins>
    </>
  )
}

function Peeker({ kind, look, choice }: { kind: Kind; look: [number, number]; choice?: Choice }) {
  const [sulking, setSulking] = useState(false)
  useEffect(() => {
    if (choice !== 'rejected') return
    setSulking(true)
    const timer = setTimeout(() => setSulking(false), 900)
    return () => {
      clearTimeout(timer)
      setSulking(false)
    }
  }, [choice])
  return (
    <div className={'document-bot is-' + kind} data-bot-of={kind} data-choice={choice}>
      <div>
        <Bot kind={kind} look={look} track={false} eyes={sulking ? 'shut' : choice === 'accepted' ? 'happy' : 'open'} />
      </div>
    </div>
  )
}

export default function Document() {
  const [choices, setChoices] = useState<Choices>({})
  const [saved, setSaved] = useState(false)
  const head = useSeen<HTMLHeadingElement>()
  const stage = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLElement>(null)

  const left = changes.filter((c) => !choices[c.by]).length
  const cost = (c: Change) => c.cost![choices[c.by] === 'accepted' ? 1 : 0]
  const total = rows.reduce((sum, row) => sum + (Array.isArray(row) ? row[1] : cost(row)), 0)

  // The sheet straightens as it comes up the screen.
  useScroll(stage, (_, box) => {
    const t = Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight * 0.72)))
    stage.current!.style.setProperty('--t', String(t))
  })

  // Threads follow their lines while the text folds and reflows.
  useEffect(() => {
    const root = stage.current!
    const paper = root.querySelector<HTMLElement>('.document-paper')!
    const draw = () => {
      for (const { by } of changes) {
        const bot = root.querySelector<HTMLElement>('.document-bot.is-' + by)!
        const line = root.querySelector<HTMLElement>('[data-line=' + by + ']')!
        let x = 12
        let y = 14
        for (let n = line; n !== paper; n = n.offsetParent as HTMLElement) {
          x += n.offsetLeft
          y += n.offsetTop
        }
        bot.style.setProperty('--line', y + 'px')
        const style = getComputedStyle(bot)
        const from = [
          bot.offsetLeft + bot.offsetWidth * +style.getPropertyValue('--from-x'),
          bot.offsetTop + bot.offsetHeight * +style.getPropertyValue('--from-y'),
        ]
        const right = by === 'ghost'
        const end = right ? paper.offsetWidth - x + 18 : x - 18
        // How far outside the paper the thread swings, kept inside the page margin.
        const out = Math.min(46, root.getBoundingClientRect().left * 0.55)
        const bend = ((right ? paper.offsetWidth + out : -out) - (from[0] + end) / 8) / 0.75
        root
          .querySelector('[data-thread-of=' + by + ']')!
          .setAttribute('d', `M${from}C${bend} ${from[1]} ${bend} ${y} ${end} ${y}`)
      }
    }
    const resize = new ResizeObserver(draw)
    resize.observe(paper)
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue
          const by = (target as HTMLElement).dataset.line
          const what = by ? root.querySelector('[data-thread-of=' + by + ']')! : target
          what.setAttribute('data-seen', '')
          seen.unobserve(target)
        }
      },
      { rootMargin: '0px 0px -16% 0px' },
    )
    root.querySelectorAll('[data-line], .document-bot').forEach((n) => seen.observe(n))
    return () => {
      resize.disconnect()
      seen.disconnect()
    }
  }, [])

  // The pressed button is about to go, so hand focus to the next thing to do.
  function next(e: MouseEvent, selector: string) {
    section.current!.querySelector<HTMLElement>(selector)?.focus({ preventScroll: e.detail > 0 })
  }
  function decide(e: MouseEvent, by: Kind, choice: Choice) {
    const after = changes.find((c) => c.by !== by && !choices[c.by])
    setChoices({ ...choices, [by]: choice })
    next(e, after ? '[data-accept=' + after.by + ']' : '.document-save')
  }

  function finish(e: MouseEvent, save: boolean) {
    // Render first: the button to focus is not there, or is folded away, until then.
    flushSync(() => {
      setSaved(save)
      if (!save) setChoices({})
    })
    next(e, save ? '.document-again' : '[data-accept=hexagon]')
  }

  const controls = ({ by, role, why, old, now, cost }: Change) => {
    const name = `${names[by]}’s change: “${now}”${cost ? ` for £${cost[1]}` : ''} instead of “${old}”${cost ? ` for £${cost[0]}` : ''}`
    return (
      <div className="document-fold" data-shut={choices[by] && ''}>
        <div className="document-decide">
          <button data-accept={by} aria-label={'Accept ' + name} onClick={(e) => decide(e, by, 'accepted')}>
            Accept
          </button>
          <button aria-label={'Reject ' + name} onClick={(e) => decide(e, by, 'rejected')}>
            Reject
          </button>
          <p>
            {names[by]}, {role}: {why}
          </p>
        </div>
      </div>
    )
  }

  return (
    <section className="section document" ref={section} aria-labelledby="document-title">
      <h2 className="title rise" id="document-title" ref={head}>
        You have the last word.
        <span>They do the writing.</span>
      </h2>

      <div className="document-stage" ref={stage}>
        <i className="document-in" data-thread-in="" />
        <i className="document-out" data-thread-out="" />
        <div className="document-tilt">
          <Peeker kind="ghost" look={[0.1, 0.1]} choice={choices.ghost} />
          <Peeker kind="hexagon" look={[-0.45, 0.6]} choice={choices.hexagon} />
          <Peeker kind="cloud" look={[-0.5, 0.1]} choice={choices.cloud} />
          <div className="document-old" />
          <div className="document-old" />
          {saved && <div className="document-old" />}
          <article className="document-paper" data-saved={saved || undefined} aria-label="Dinner for twelve, an example document">
            <h3>Dinner for twelve</h3>
            <p className="document-date">Saturday 13 March, our place. Food on the table at eight.</p>
            <p>
              Twelve people, one oven, £{kitty}. Two don’t eat meat and three are driving home.
            </p>
            <table>
              <thead className="sr">
                <tr>
                  <th>What to buy</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) =>
                  Array.isArray(row) ? (
                    <tr key={row[0]}>
                      <th scope="row">{row[0]}</th>
                      <td>£{row[1]}</td>
                    </tr>
                  ) : (
                    <tr key={row.by} className={'bot-' + row.by}>
                      <th scope="row">
                        <Words {...row} choice={choices[row.by]} />
                        {controls(row)}
                      </th>
                      <td>
                        <Words old={'£' + row.cost![0]} now={'£' + row.cost![1]} by={row.by} choice={choices[row.by]} />
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">
                    Total
                    <p>
                      £{(total / 12).toFixed(2)} each, with £{kitty - total} to spare
                    </p>
                  </th>
                  <td>£{total}</td>
                </tr>
              </tfoot>
            </table>
            <h4>On the day</h4>
            <p>The main goes in at half past five, comes out at seven and rests while the potatoes crisp.</p>
            <div className="document-change bot-cloud">
              <Words {...serving} choice={choices.cloud} />
              {controls(serving)}
            </div>
            <div className="document-finish">
              <p role="status" id="document-status">
                {saved
                  ? 'Version 3 saved. Earlier ones are kept.'
                  : left
                    ? `${left} ${left > 1 ? 'changes' : 'change'} to decide`
                    : `All decided, at £${total}`}
              </p>
              {saved ? (
                <button className="document-again" onClick={(e) => finish(e, false)}>
                  Start over
                </button>
              ) : (
                <button
                  className="button document-save"
                  aria-disabled={left > 0}
                  aria-describedby="document-status"
                  onClick={(e) => !left && finish(e, true)}
                >
                  Save version
                </button>
              )}
            </div>
          </article>
          <svg className="document-threads" aria-hidden="true">
            {changes.map(({ by }) => (
              <path key={by} data-thread-of={by} data-choice={choices[by]} pathLength={1} />
            ))}
          </svg>
        </div>
      </div>

      <div className="document-words">
        <p>Every change they suggest is marked. Nothing goes in until you accept it.</p>
        <p>Download the plan as Word, PDF or Markdown, or publish it as a page. Every version is kept.</p>
      </div>
    </section>
  )
}
