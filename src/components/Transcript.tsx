import { accessOf, greeting } from '../session.ts'
import { memo, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { Markdown } from './Markdown.ts'
export { Markdown } from './Markdown.ts'
import { CornerDownRight, SlidersHorizontal, BookOpen } from 'lucide-react'
import type { Turn } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { Button } from './ui/button'
import { AttachmentList } from './Attachments'
import { MessageMenu } from './MessageMenu'
function speaker(turn: Turn, store: Store) {
  const guest = turn.author === 'You' && !!turn.byId && turn.byId !== store.db.user
  return guest ? turn.by || 'Guest' : turn.author
}
function excerpt(text: string) {
  const line = text.replace(/[#>*_`[\]]/g, '').replace(/\s+/g, ' ').trim()
  if (!line) return ''
  return line.length > 96 ? line.slice(0, 93).trimEnd() + '…' : line
}
const Message = memo(function Message({
  turn: m,
  store,
  name,
  label,
  timestamps,
  replies,
  onJump,
}: {
  turn: Turn
  store: Store
  name: string
  label: string
  timestamps: boolean
  replies: Turn[]
  onJump: (id: string) => void
}) {
  const mine = m.author === 'You'
  const target = m.replyTo ? store.session.messages.find((item) => item.id === m.replyTo) : undefined
  const snippet = target ? excerpt(target.text) : ''
  const replyLabel = m.note || (target ? 'Replying to ' + speaker(target, store) : '')
  return (
    <article className="message" id={'turn-' + m.id}>
      <Avatar family={m.family || m.author} name={name} />
      <div className="message-content">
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
                {m.role && (
                  <button
                    className={'role ' + m.family}
                    onClick={() => {
                      store.activeRole = m.author
                      store.show('roles')
                    }}
                  >
                    {m.role}
                  </button>
                )}
                <span className={m.live ? 'live-badge' : 'simulated-flag'}>
                  {m.live ? 'Live' : 'Simulated'}
                </span>
              </>
            )
          )}
          {timestamps && (
            <time dateTime={new Date(m.time).toISOString()}>
              {new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>
          )}
          <MessageMenu store={store} turn={m} />
        </div>
        {replyLabel &&
          (target ? (
            <button type="button" className="note" onClick={() => onJump(target.id)}>
              <CornerDownRight size={14} />
              <span>{replyLabel}</span>
              {snippet && <span className="note-quote">{snippet}</span>}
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
            <Markdown text={m.text} />
          </div>
        )}
        {m.error && (
          <p className="error-turn" role="status">
            Reply failed · {m.error}
          </p>
        )}
        {replies.length > 0 && (
          <button type="button" className="replies" onClick={() => onJump(replies[0].id)}>
            {replies.length === 1 ? '1 reply' : replies.length + ' replies'}
          </button>
        )}
      </div>
    </article>
  )
})
function LiveReply({
  store,
  index,
  follow,
}: {
  store: Store
  index: number
  follow: { current: boolean }
}) {
  const text = useSyncExternalStore(store.watchStream, () => store.active?.steps.get(index)?.text ?? '')
  const agent = store.active?.steps.get(index)?.agent
  useLayoutEffect(() => {
    const el = document.getElementById('feed')
    if (el && follow.current) el.scrollTop = el.scrollHeight
  }, [text, follow])
  if (!agent) return null
  return (
    <article className="message streaming">
      <Avatar family={agent.family} />
      <div className="message-content">
        <div className="typing" role="status">
          {agent.handle} · Live{' '}
          <span>
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="prose" aria-live="off">
          <Markdown text={text} session={store.session} />
        </div>
      </div>
    </article>
  )
}
export function Transcript({ store }: { store: Store }) {
  const s = store.session,
    feed = useRef<HTMLDivElement>(null),
    follow = useRef(true)
  const pending = [...(store.active?.steps.values() || [])]
  useLayoutEffect(() => {
    const el = feed.current!
    if (follow.current) el.scrollTop = el.scrollHeight
  }, [s.messages.length, pending.map((item) => item.text.length).join(',')])
  function jump(id: string) {
    const el = document.getElementById('turn-' + id)
    if (!el) return
    follow.current = false
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.remove('turn-mark')
    void el.offsetWidth
    el.classList.add('turn-mark')
  }
  return (
    <>
      {accessOf(s) !== 'view' && !!s.team.length && (
        <div className="toolbar" id="tools">
          <Button
            variant="ghost"
            onClick={() => {
              store.activeRole = s.lead
              store.show('roles')
            }}
          >
            <SlidersHorizontal size={16} />
            Model roles
          </Button>
        </div>
      )}
      <div
        id="feed"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100
        }}
        className={s.messages.length ? '' : 'empty'}
      >
        {!s.messages.length ? (
          <div className="intro">
            <h1>
              <img src="/assets/mark.svg" alt="" />
              <span>{greeting(store.db.name, new Date().getHours())}</span>
            </h1>
            {s.context.brief && !s.input && (
              <button
                className="basic brief-start"
                onClick={() => {
                  store.input('Use the shared brief to create a ' + s.context.format.toLowerCase() + '.')
                  store.send()
                }}
              >
                <BookOpen size={16} /> Start from brief
              </button>
            )}
          </div>
        ) : (
          <div className="stream">
            <div
              role="log"
              aria-label="Conversation history"
              aria-live="polite"
              aria-relevant="additions"
            >
              {s.messages.map((m) => {
                // Messages from collaborators in a shared session carry their name.
                const guest = m.author === 'You' && !!m.byId && m.byId !== store.db.user
                return (
                  <Message
                    key={m.id}
                    turn={m}
                    store={store}
                    name={guest ? m.by || 'Guest' : store.db.name}
                    label={guest ? m.by || 'Guest' : m.author}
                    timestamps={store.db.timestamps}
                    replies={s.messages.filter((item) => item.replyTo === m.id)}
                    onJump={jump}
                  />
                )
              })}
            </div>
            {pending.map(({ agent, index }) => (
              <LiveReply key={agent.handle} store={store} index={index} follow={follow} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}
