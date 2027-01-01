import { corrected, current, latestRound } from '../../core/turns.ts'
import { safeSources } from '../../core/search.ts'
import { feedNudge, feedPin } from '../feed.ts'
import { inlineRuns, shapeReply, streamingParts } from '../prose.ts'
import { accessOf, greeting } from '../session.ts'
import {
  Fragment,
  memo,
  type CSSProperties,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { CodeBlock } from './CodeBlock.ts'
import { Markdown } from './Markdown.ts'
export { Markdown } from './Markdown.ts'
import { ArrowDown, CornerDownRight, Maximize2, Minimize2, Plug, RotateCcw } from 'lucide-react'
import type { Agent, Session, Source, Turn } from '../../core/types.ts'
import { tokensSpent } from '../../core/types.ts'
import { labelOf, labels } from '../models.ts'
import type { Store } from '../store.ts'
import { AIBadge } from './AIBadge'
export { AIBadge } from './AIBadge'
import { Avatar } from './Avatar'
import { BrandMark } from './BrandMark'
import { AttachmentList } from './Attachments'
import { TextWait } from './Picture'
import { Compare } from './Compare'
import { NotionCard } from './NotionCard'
import { MessageMenu } from './MessageMenu'
import './answers.css'
import { TurnRail } from './TurnRail'
import { Sources } from './Sources'
// A reply shows the links its own search returned. Old sessions kept links on the person's turn,
// so a reply without its own falls back to those.
function roundSources(store: Store, turn?: Turn, own = turn?.sources) {
  if (own?.length) return safeSources(own)
  const messages = current(store.session.messages)
  const start = turn ? messages.findIndex((item) => item.id === turn.id) - 1 : messages.length - 1
  for (let i = start; i >= 0; i--) {
    if (messages[i].author === 'You') return safeSources(messages[i].sources)
  }
  return []
}
// Everyone a message could name: the models here now, and those that wrote earlier. Older messages use
// the numbered handles, such as "GPT-2".
const modelNames = (s: Session) =>
  ['all', ...new Set([...labels(s)].flat()), ...new Set(s.team.map((a) => a.family))].join('\n')
function speaker(turn: Turn, store: Store) {
  const guest = turn.author === 'You' && !!turn.byId && turn.byId !== store.db.user
  return guest ? turn.by || 'Guest' : labelOf(store.session, turn.author)
}
const Message = memo(function Message({
  turn: m,
  store,
  name,
  label,
  names,
  timestamps,
  replies,
  last,
  again,
  unasked,
  filed,
  onJump,
}: {
  turn: Turn
  store: Store
  name: string
  label: string
  names: string
  timestamps: boolean
  replies: Turn[]
  last: boolean
  // This reply can be tried again, or this message edited.
  again: boolean
  // Models this message names that were not asked and have not replied, joined with spaces.
  unasked: string
  filed?: string
  onJump: (id: string) => void
}) {
  const mine = m.author === 'You'
  // The reply is text for a Notion page.
  const card = !mine && !!m.filing && !m.error
  const target = m.replyTo
    ? current(store.session.messages).find((item) => item.id === m.replyTo)
    : undefined
  // A note keeps the handle, so it follows a name that changes.
  const replyLabel =
    (target ? m.note?.replace(target.author, speaker(target, store)) : m.note) || (target ? 'Replying to ' + speaker(target, store) : '')
  const own = mine && label === 'You'
  const kind = own ? 'person mine' : mine ? 'person' : 'reply'
  return (
    <article className={'message ' + kind + (last ? ' last' : '')} id={'turn-' + m.id}>
      {!own && <Avatar family={m.family || m.author} name={name} />}
      <div className="message-content">
        {own && !m.manual ? (
          <b className="sr-only">You</b>
        ) : (
          <div className="by">
            {!mine && m.originalModel && m.originalModel !== label ? (
              // On a phone there is nothing to hover over, so a tap says which model it is.
              <button
                type="button"
                className="who"
                title={m.originalModel}
                onClick={() => store.toast(m.originalModel!)}
              >
                {label}
              </button>
            ) : (
              <b>{label}</b>
            )}
            {m.manual ? (
              <button
                className="import-badge"
                onClick={() => {
                  store.message = m
                  store.show('importInfo')
                }}
              >
                Imported
              </button>
            ) : (
              !mine && (
                <>
                  <AIBadge />
                  {m.role && (
                    <button className="role" onClick={() => store.showContext(true, m.author)}>
                      {m.role}
                    </button>
                  )}
                  {!m.live && <span className="simulated-flag">Simulated</span>}
                </>
              )
            )}
          </div>
        )}
        {replyLabel &&
          (target ? (
            <button type="button" className="note" onClick={() => onJump(target.id)}>
              <CornerDownRight size={14} />
              <span>{replyLabel}</span>
            </button>
          ) : (
            <div className="note">
              <CornerDownRight size={14} />
              {replyLabel}
            </div>
          ))}
        <AttachmentList items={m.attachments} session={store.session} />
        {m.text && !card && (
          <div className="prose">
            <Markdown text={shapeReply(m.text)} names={names} person={mine} />
          </div>
        )}
        {card && <NotionCard store={store} turn={m} filed={filed} />}
        {!mine && <Sources sources={roundSources(store, m)} />}
        {m.error && (
          <p className="error-turn" role="status">
            Reply failed · {m.error}
          </p>
        )}
        {m.error === tokensSpent && (
          <button type="button" className="retry" onClick={() => store.navigate('accounts')}>
            <Plug size={15} />
            Connect an account
          </button>
        )}
        {m.error && m.error !== tokensSpent && again && (
          <button type="button" className="retry" onClick={() => store.redo(m)}>
            <RotateCcw size={15} />
            Try again
          </button>
        )}
        {unasked && (
          <p className="unasked">
            {unasked.split(' ').map((name) => (
              <span key={name}>
                {labelOf(store.session, name)} was mentioned, not asked.
                <button type="button" onClick={() => store.askToo(m, name)}>
                  Ask {labelOf(store.session, name)}
                </button>
              </span>
            ))}
          </p>
        )}
        <div className="msg-foot">
          <MessageMenu store={store} turn={m} again={again} />
          {replies.length > 0 && (
            <button type="button" className="replies" onClick={() => onJump(replies[0].id)}>
              {replies.length === 1 ? '1 reply' : replies.length + ' replies'}
            </button>
          )}
          {timestamps && (
            <time dateTime={new Date(m.time).toISOString()}>
              {new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>
          )}
        </div>
      </div>
    </article>
  )
})
function StreamTail({ text, code }: { text: string; code: boolean }) {
  if (!text) return null
  if (code) {
    // The language is known once its line is complete.
    const [, lang, body] = text.match(/^```([^\s`]*)[^\n]*\n([\s\S]*)/) || []
    return <CodeBlock code={body || ''} lang={lang} />
  }
  const item = /^\s*(?:\d+\.|[-*])\s/.test(text)
  return (
    <span className={item ? 'stream-line item' : 'stream-line'}>
      {inlineRuns(text).map((run, index) =>
        run.kind === 'text' ? (
          run.value
        ) : run.kind === 'strong' ? (
          <strong key={index}>{run.value}</strong>
        ) : (
          <code key={index}>{run.value}</code>
        ),
      )}
    </span>
  )
}
// 'glide' while the feed is on its way to the end, so passing older messages does not count as leaving it.
type Follow = { current: boolean | 'glide' }
const motion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
function glide(el: HTMLElement, follow: Follow) {
  follow.current = 'glide'
  el.scrollTo({ top: el.scrollHeight, behavior: motion() })
}
function LiveReply({
  store,
  index,
  follow,
}: {
  store: Store
  index: number
  follow: Follow
}) {
  // Each step is a new object, so a search or its links repaint the bubble before any text does.
  const read = () => store.run?.steps.get(index)
  const step = useSyncExternalStore(store.watchStream, read, read)
  const text = step?.text ?? ''
  const agent = step?.agent
  const { done, tail, code } = streamingParts(text)
  useLayoutEffect(() => {
    const el = document.getElementById('feed')
    if (!el || !follow.current) return
    // The end moved while the feed was on its way there, or a picture's place opened below the screen.
    if (follow.current === 'glide' || step?.drawing) return glide(el, follow)
    const gap = el.scrollHeight - el.clientHeight - el.scrollTop
    const nudge = feedNudge(gap)
    if (nudge) el.scrollTop += nudge
  }, [step, follow])
  if (!agent) return null
  return (
    <article className="message streaming">
      <Avatar family={agent.family} />
      <div className="message-content">
        <div className="by">
          <b title={agent.name}>{labelOf(store.session, agent.handle)}</b>
          <AIBadge />
          <span className={step?.searching ? 'live-badge truncate' : 'live-badge'}>
            Live
            {/* One element throughout, so screen readers announce the change to "Searching: …". */}
            <span
              className={step?.searching ? undefined : 'typing'}
              role="status"
              aria-label={step?.searching ? undefined : step?.drawing ? 'Drawing' : 'Writing'}
            >
              {step?.searching ? (
                ' · Searching: ' + step.searching
              ) : (
                <>
                  <i />
                  <i />
                  <i />
                </>
              )}
            </span>
          </span>
        </div>
        <div className="prose" aria-live="off">
          {done && (
            <Markdown
              text={shapeReply(done)}
              session={store.session}
              names={modelNames(store.session)}
            />
          )}
          <StreamTail text={tail} code={code} />
        </div>
        {step.drawing ? (
          <div className="pictures">
            {Array.from({ length: step.drawing }, (_, i) => (
              <div key={i} className="picture skeleton" />
            ))}
          </div>
        ) : (
          !text && <TextWait />
        )}
        <Sources sources={roundSources(store, undefined, step?.sources)} />
      </div>
    </article>
  )
}
export function Transcript({ store }: { store: Store }) {
  const s = store.session,
    feed = useRef<HTMLDivElement>(null),
    follow = useRef<boolean | 'glide'>(true)
  const [away, setAway] = useState(false)
  // The side-by-side answer shown at full size.
  const [opened, setOpened] = useState('')
  const view = accessOf(s) === 'view'
  const messages = current(s.messages)
  const redo = store.run?.redo
  const pending = redo ? [] : [...(store.run?.steps.values() || [])]
  const latest = store.run || view ? [] : latestRound(s.messages)
  const names = modelNames(s)
  const shown = labels(s)
  const label = (handle: string) => shown.get(handle) || handle
  const lastAsked = messages.findLast((m) => m.author === 'You')
  // Answers to a Parallel message share one row. Every other turn has its own.
  const rows: { asked?: Turn; turns: Turn[]; pick?: Turn }[] = []
  for (const m of messages) {
    const open = rows.at(-1)
    if (m.author !== 'You' && open?.asked) open.turns.push(m)
    else rows.push({ turns: [m] })
    if (m.author === 'You' && m.parallel) rows.push({ asked: m, turns: [] })
  }
  for (const row of rows)
    if (row.asked) row.pick = row.turns.find((m) => m.id === s.picks?.[row.asked!.id])
  const count = useRef(s.messages.length)
  useLayoutEffect(() => {
    const el = feed.current
    const last = s.messages.at(-1)
    // Sending a message always takes you to it. Replies and other people's messages never move you.
    if (last && s.messages.length > count.current && speaker(last, store) === 'You') {
      follow.current = 'glide'
      setAway(false)
    }
    count.current = s.messages.length
    if (!el || !follow.current) return
    if (follow.current === 'glide') glide(el, follow)
    // Opening a session starts at the end.
    else el.scrollTop = el.scrollHeight
  }, [s.messages.length, store.comparing.size, s.comparisons])
  // The reader takes over on the way to the end.
  const stay = () => {
    const el = feed.current
    if (el && follow.current === 'glide')
      follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < feedPin
  }
  function jump(id: string, block: ScrollLogicalPosition = 'center') {
    const el = document.getElementById('turn-' + id)
    if (!el) return
    follow.current = false
    const folded = el.closest('details')
    if (folded) folded.open = true
    el.scrollIntoView({ behavior: motion(), block })
    el.classList.remove('turn-mark')
    void el.offsetWidth
    el.classList.add('turn-mark')
  }
  const writing = ({ agent, index }: { agent: Agent; index: number }) => (
    <LiveReply key={agent.handle} store={store} index={index} follow={follow} />
  )
  const message = (m: Turn) => {
    if (redo === m.id && store.run?.steps.size) return writing(store.run.steps.get(0)!)
    // Messages from collaborators in a shared session carry their name.
    const guest = m.author === 'You' && !!m.byId && m.byId !== store.db.user
    return (
      <Message
        turn={m}
        store={store}
        name={guest ? m.by || 'Guest' : store.db.name}
        label={guest ? m.by || 'Guest' : m.manual ? m.author : label(m.author)}
        names={names}
        timestamps={store.db.timestamps}
        replies={messages.filter((item) => item.replyTo === m.id)}
        last={m === messages.at(-1)}
        again={latest.includes(m) && !guest && !m.manual}
        unasked={
          latest.includes(m) && !guest
            ? (m.mentioned || []).filter((name) => !latest.some((r) => r.author === name)).join(' ')
            : ''
        }
        filed={s.filed?.[m.id]}
        onJump={jump}
      />
    )
  }
  const card = (m: Turn) =>
    s.comparisons?.[m.id]?.differ.length ? (
      <Compare
        key={m.id}
        messages={messages}
        turn={m}
        value={s.comparisons[m.id]}
        onJump={jump}
        label={label}
        settle={view ? undefined : store.discuss}
        busy={!!store.run}
      />
    ) : (
      store.comparing.has(m.id) && (
        <p key={m.id} className="comparing">
          Comparing replies…
        </p>
      )
    )
  const redone = corrected(messages)
  const single = (m: Turn) =>
    redone.has(m.id) ? (
      <details key={m.id} className="earlier">
        <summary>{label(m.author)}’s first version, corrected below</summary>
        {message(m)}
      </details>
    ) : (
      <Fragment key={m.id}>{message(m)}</Fragment>
    )
  return (
    <>
      <div
        id="feed"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget
          const end = el.scrollHeight - el.scrollTop - el.clientHeight < feedPin
          if (follow.current === 'glide' && !end) return
          follow.current = end
          setAway(!end)
        }}
        onWheel={stay}
        onTouchMove={stay}
        onPointerDown={stay}
        onKeyDown={stay}
        className={s.messages.length ? '' : 'empty'}
      >
        {!s.messages.length ? (
          <div className="intro">
            <h1>
              <span
                className="hello-mark"
                onPointerEnter={(e) => {
                  const el = e.currentTarget
                  el.classList.remove('hop')
                  void el.offsetWidth
                  el.classList.add('hop')
                }}
              >
                <BrandMark />
              </span>
              <span>{greeting(store.db.name, new Date().getHours(), store.hello)}</span>
            </h1>
            {s === store.temporary && <p>This session won’t be saved</p>}
          </div>
        ) : (
          <div className="stream">
            <div
              role="log"
              aria-label="Conversation history"
              aria-live="polite"
              aria-relevant="additions"
            >
              {rows.map((entry) => {
                if (!entry.asked) return single(entry.turns[0])
                const { asked, turns, pick } = entry
                const live = asked === lastAsked ? pending : []
                // In the order the models were asked, whoever finishes first.
                const place = (name: string) => asked.recipients?.indexOf(name) ?? 0
                const columns = [
                  ...turns.map((m) => ({ name: m.author, view: message(m) })),
                  ...live.map((step) => ({ name: step.agent.handle, view: writing(step) })),
                ].sort((x, y) => place(x.name) - place(y.name))
                return (
                  <Fragment key={'answers-' + asked.id}>
                    {pick ? (
                      <div className="picked">
                        {message(pick)}
                        {!view && (
                          <button type="button" className="retry all" onClick={() => store.pick(asked)}>
                            Show all {turns.length} answers
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="answers" style={{ '--n': columns.length } as CSSProperties}>
                        {columns.map(({ name, view: column }) => {
                          const reply = turns.find((m) => m.author === name && !m.error)
                          const card = asked.id + ' ' + name
                          const open = opened === card
                          const size = open ? 'Shrink' : 'Expand'
                          return (
                            <div key={name} className={open ? 'open' : ''}>
                              {column}
                              <button
                                type="button"
                                className="size"
                                title={size}
                                aria-label={size + ' ' + label(name) + '’s answer'}
                                aria-expanded={open}
                                onClick={() => setOpened(open ? '' : card)}
                              >
                                {open ? <Minimize2 /> : <Maximize2 />}
                              </button>
                              {reply && !view && turns.length > 1 && !store.run && (
                                <button
                                  type="button"
                                  className="retry"
                                  title={'Continue from ' + label(name) + '’s answer only'}
                                  onClick={() => store.pick(asked, reply)}
                                >
                                  Use this one
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                    {!pick && turns.map(card)}
                  </Fragment>
                )
              })}
              {store.run?.reading && (
                <p className="comparing" role="status">
                  Reading {store.run.reading}…
                </p>
              )}
            </div>
            {!lastAsked?.parallel && pending.map(writing)}
          </div>
        )}
      </div>
      <TurnRail
        turns={messages
          .filter((m) => m.author === 'You')
          .map((m) => {
            const who = speaker(m, store)
            const text =
              m.text.slice(0, 160).replace(/\s+/g, ' ').trim() ||
              m.attachments?.[0]?.name ||
              'Attachment'
            return { id: m.id, label: who === 'You' ? text : who + ': ' + text }
          })}
        onJump={(id) => jump(id, 'start')}
      />
      {away && !!s.messages.length && (
        <div className="jump">
          <button
            type="button"
            title="Latest message"
            aria-label="Go to latest message"
            onClick={() => {
              setAway(false)
              glide(feed.current!, follow)
            }}
          >
            <ArrowDown />
          </button>
        </div>
      )}
    </>
  )
}
