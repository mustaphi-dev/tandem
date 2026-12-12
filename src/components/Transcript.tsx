import { memo, useLayoutEffect, useRef } from 'react'
import { Markdown } from './Markdown.ts'
export { Markdown } from './Markdown.ts'
import {
  Ellipsis,
  FileText,
  CornerDownRight,
  Plug,
  SlidersHorizontal,
  ChevronDown,
  Workflow,
  BookOpen,
  UsersRound,
} from 'lucide-react'
import type { Turn } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { Button, IconButton } from './ui/button'
const Message = memo(function Message({
  turn: m,
  store,
  name,
}: {
  turn: Turn
  store: Store
  name: string
}) {
  const mine = m.author === 'You'
  return (
    <article className="message">
      <Avatar family={m.family || m.author} name={name} />
      <div className="message-content">
        <div className="by">
          <b>{m.author}</b>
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
          <time dateTime={new Date(m.time).toISOString()}>
            {new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </time>
          <span className="msg-actions">
            <IconButton
              label={'Actions for ' + m.author + ' message'}
              onClick={() => {
                store.message = m
                store.show('message')
              }}
            >
              <Ellipsis size={18} />
            </IconButton>
          </span>
        </div>
        {m.note && (
          <div className="note">
            <CornerDownRight size={14} />
            {m.note}
          </div>
        )}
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
      </div>
    </article>
  )
})
export function Transcript({ store }: { store: Store }) {
  const s = store.session,
    feed = useRef<HTMLDivElement>(null),
    follow = useRef(true)
  const pending = [...(store.active?.steps.values() || [])]
  useLayoutEffect(() => {
    const el = feed.current!
    if (follow.current) el.scrollTop = el.scrollHeight
  }, [s.messages.length, pending.map((item) => item.text.length).join(',')])
  return (
    <>
      <div className="toolbar" id="tools">
        <button className="mode" onClick={() => store.show('mode')}>
          <Workflow className="accent" size={18} />
          {s.mode}
          <ChevronDown size={15} />
        </button>
        <Button
          variant="ghost"
          onClick={() => {
            store.activeRole = s.lead
            store.show('roles')
          }}
          disabled={!s.team.length}
        >
          <SlidersHorizontal size={16} />
          Model roles
        </Button>
      </div>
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
            {s.team.length > 0 && (
              <span className="duo">
                {s.team.slice(0, 4).map((a) => (
                  <Avatar family={a.family} key={a.handle} />
                ))}
              </span>
            )}
            <h1>{s.context.brief ? 'Your brief is ready' : 'What are we working on?'}</h1>
            <p>
              {s.context.brief ||
                (!store.pool.team.length
                  ? 'Connect a model or try the example with simulated replies.'
                  : 'Choose models below or mention them with @.')}
            </p>
            <div className="starters">
              {s.context.brief ? (
                <>
                  <Button variant="outline" onClick={() => store.show('context')}>
                    <BookOpen size={16} />
                    Edit brief
                  </Button>
                  <Button
                    onClick={() => {
                      store.input(
                        'Use the shared brief to create a ' + s.context.format.toLowerCase() + '.',
                      )
                      store.send()
                    }}
                  >
                    Start round
                  </Button>
                </>
              ) : (
                <>
                  {!store.pool.team.length ? (
                    <Button onClick={() => store.navigate(true)}>
                      <Plug size={16} />
                      Set up models
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => {
                        store.picker = ''
                        store.refresh()
                      }}
                    >
                      <UsersRound size={16} />
                      Choose models
                    </Button>
                  )}
                  <Button variant="outline" onClick={store.example}>
                    <FileText size={16} />
                    Load example
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="stream">
            <div role="log" aria-label="Conversation history" aria-live="polite" aria-relevant="additions">
              {s.messages.map((m) => (
                <Message key={m.id} turn={m} store={store} name={store.db.name} />
              ))}
            </div>
            {pending.map(({ agent, text }) => (
              <article key={agent.handle} className="message streaming">
                <Avatar family={agent.family} />
                <div className="message-content">
                  <div className="typing" role="status">
                    {agent.handle} · {agent.accountId ? 'Live' : 'Simulated'}{' '}
                    <span>
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                  <div className="prose" aria-live="off">
                    {text}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
