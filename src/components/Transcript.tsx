import { current, latestRound } from '../../core/turns.ts'
import { safeSources } from '../../core/search.ts'
import { feedNudge, feedPin } from '../feed.ts'
import { inlineRuns, shapeReply, streamingParts } from '../prose.ts'
import { accessOf, greeting } from '../session.ts'
import { Fragment, memo, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Markdown } from './Markdown.ts'
export { Markdown } from './Markdown.ts'
import { ArrowDown, CornerDownRight, RotateCcw } from 'lucide-react'
import type { Source, Turn } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { BrandMark } from './BrandMark'
import { AttachmentList } from './Attachments'
import { Compare } from './Compare'
import { MessageMenu } from './MessageMenu'
import { TurnRail } from './TurnRail'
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
function Sources({ sources }: { sources: Source[] }) {
  if (!sources.length) return null
  return (
    <ul className="sources">
      {sources.map((item) => (
        <li key={item.url}>
          <a href={item.url} target="_blank" rel="noreferrer noopener" title={item.snippet}>
            {item.title}
          </a>
        </li>
      ))}
    </ul>
  )
}
// AI Act Art 50(1): handles can be any name, so every model reply says it is AI in text.
export function AIBadge() {
  return (
    <span className="ai-badge">
      <span aria-hidden="true">AI</span>
      <span className="sr-only">, AI model</span>
    </span>
  )
}
function speaker(turn: Turn, store: Store) {
  const guest = turn.author === 'You' && !!turn.byId && turn.byId !== store.db.user
  return guest ? turn.by || 'Guest' : turn.author
}
const Message = memo(function Message({
  turn: m,
  store,
  name,
  label,
  timestamps,
  replies,
  last,
  again,
  onJump,
}: {
  turn: Turn
  store: Store
  name: string
  label: string
  timestamps: boolean
  replies: Turn[]
  last: boolean
  // This reply can be tried again, or this message edited.
  again: boolean
  onJump: (id: string) => void
}) {
  const mine = m.author === 'You'
  const target = m.replyTo ? current(store.session.messages).find((item) => item.id === m.replyTo) : undefined
  const replyLabel = m.note || (target ? 'Replying to ' + speaker(target, store) : '')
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
            <b>{label}</b>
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
                    <button
                      className="role"
                      onClick={() => store.showContext(true, m.author)}
                    >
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
        {m.text && (
          <div className="prose">
            <Markdown text={shapeReply(m.text)} />
          </div>
        )}
        {!mine && <Sources sources={roundSources(store, m)} />}
        {m.error && (
          <p className="error-turn" role="status">
            Reply failed · {m.error}
          </p>
        )}
        {m.error && again && (
          <button type="button" className="retry" onClick={() => store.redo(m)}>
            <RotateCcw size={15} />
            Try again
          </button>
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
    const body = text.replace(/^```[^\n]*\n?/, '')
    return (
      <pre className="stream-code">
        <code>{body}</code>
      </pre>
    )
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
function LiveReply({
  store,
  index,
  follow,
}: {
  store: Store
  index: number
  follow: { current: boolean }
}) {
  // Each step is a new object, so a search or its links repaint the bubble before any text does.
  const read = () => store.active?.steps.get(index)
  const step = useSyncExternalStore(store.watchStream, read, read)
  const text = step?.text ?? ''
  const agent = step?.agent
  const { done, tail, code } = streamingParts(text)
  useLayoutEffect(() => {
    const el = document.getElementById('feed')
    if (!el || !follow.current) return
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
          <b>{agent.handle}</b>
          <AIBadge />
          <span className={step?.searching ? 'live-badge truncate' : 'live-badge'}>
            Live
            {/* One element throughout, so screen readers announce the change to "Searching: …". */}
            <span
              className={step?.searching ? undefined : 'typing'}
              role="status"
              aria-label={step?.searching ? undefined : 'Writing'}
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
          {done && <Markdown text={shapeReply(done)} session={store.session} />}
          <StreamTail text={tail} code={code} />
        </div>
        <Sources sources={roundSources(store, undefined, step?.sources)} />
      </div>
    </article>
  )
}
export function Transcript({ store }: { store: Store }) {
  const s = store.session,
    feed = useRef<HTMLDivElement>(null),
    follow = useRef(true)
  const [away, setAway] = useState(false)
  const messages = current(s.messages)
  const redo = store.active?.redo
  const pending = redo ? [] : [...(store.active?.steps.values() || [])]
  const latest = store.active || accessOf(s) === 'view' ? [] : latestRound(s.messages)
  const count = useRef(s.messages.length)
  useLayoutEffect(() => {
    const el = feed.current
    const last = s.messages.at(-1)
    // Sending a message always takes you to it. Replies and other people's messages never move you.
    if (last && s.messages.length > count.current && speaker(last, store) === 'You') {
      follow.current = true
      setAway(false)
    }
    count.current = s.messages.length
    if (!el || !follow.current) return
    el.scrollTop = el.scrollHeight
  }, [s.messages.length, store.comparing.size, s.comparisons])
  function jump(id: string, block: ScrollLogicalPosition = 'center') {
    const el = document.getElementById('turn-' + id)
    if (!el) return
    follow.current = false
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block })
    el.classList.remove('turn-mark')
    void el.offsetWidth
    el.classList.add('turn-mark')
  }
  return (
    <>
      <div
        id="feed"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < feedPin
          setAway(!follow.current)
        }}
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
          </div>
        ) : (
          <div className="stream">
            <div
              role="log"
              aria-label="Conversation history"
              aria-live="polite"
              aria-relevant="additions"
            >
              {messages.map((m) => {
                // Messages from collaborators in a shared session carry their name.
                const guest = m.author === 'You' && !!m.byId && m.byId !== store.db.user
                if (redo === m.id && store.active?.steps.size)
                  return <LiveReply key={m.id} store={store} index={0} follow={follow} />
                return (
                  <Fragment key={m.id}>
                  <Message
                    turn={m}
                    store={store}
                    name={guest ? m.by || 'Guest' : store.db.name}
                    label={guest ? m.by || 'Guest' : m.author}
                    timestamps={store.db.timestamps}
                    replies={messages.filter((item) => item.replyTo === m.id)}
                    last={m === messages.at(-1)}
                    again={latest.includes(m) && !guest && !m.manual}
                    onJump={jump}
                  />
                  {s.comparisons?.[m.id] ? (
                    <Compare store={store} turn={m} value={s.comparisons[m.id]} onJump={jump} />
                  ) : (
                    store.comparing.has(m.id) && <p className="comparing">Comparing replies…</p>
                  )}
                  </Fragment>
                )
              })}
            </div>
            {pending.map(({ agent, index }) => (
              <LiveReply key={agent.handle} store={store} index={index} follow={follow} />
            ))}
          </div>
        )}
      </div>
      <TurnRail
        turns={messages
          .filter((m) => m.author === 'You')
          .map((m) => {
            const who = speaker(m, store)
            const text = m.text.slice(0, 160).replace(/\s+/g, ' ').trim() || m.attachments?.[0]?.name || 'Attachment'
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
              const el = feed.current!
              follow.current = true
              setAway(false)
              el.scrollTop = el.scrollHeight
            }}
          >
            <ArrowDown />
          </button>
        </div>
      )}
    </>
  )
}
