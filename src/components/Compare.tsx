import { Check, MessageSquareText } from 'lucide-react'
import type { Comparison, Turn } from '../../core/types.ts'
import { accessOf } from '../session.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { AIBadge } from './Transcript'
import './compare.css'

type Props = { store: Store; turn: Turn; value: Comparison; onJump: (id: string) => void }

export function Compare({ store, turn, value: { agree, differ }, onJump }: Props) {
  const view = accessOf(store.session) === 'view'
  const messages = store.session.messages
  const round = messages.slice(0, messages.indexOf(turn) + 1)
  const models = new Set(
    round.slice(round.findLastIndex((m) => m.author === 'You') + 1).map((m) => m.author),
  ).size
  const title = !differ.length
    ? 'They agree'
    : agree.length
      ? 'Where they agree and differ'
      : 'Where they differ'
  return (
    <section className="compare" aria-label={title}>
      <h3>
        {title} <AIBadge />
      </h3>
      {agree.length > 0 && (
        <ul className="agree">
          {agree.map(({ point, names }) => (
            <li key={point}>
              <Check size={16} aria-label="Agree" />
              <span>
                {point}
                {/* Unnamed means all of them. */}
                {names.length < models && <small> {names.join(', ')}</small>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {differ.map(({ point, views }) => (
        <div className="differ" key={point}>
          <div className="point">
            <h4>{point}</h4>
            {!view && (
              <button
                type="button"
                disabled={!!store.run}
                title="Ask the models to settle this"
                onClick={() => store.discuss(point)}
              >
                <MessageSquareText size={15} />
                Settle this
              </button>
            )}
          </div>
          <ul>
            {views.map(({ name, view }) => {
              const reply = round.findLast((m) => m.author === name)
              return (
                <li key={name}>
                  <button
                    type="button"
                    title={'Go to ' + name + '’s reply'}
                    onClick={() => reply && onJump(reply.id)}
                  >
                    <Avatar family={reply?.family || name} />
                    {name}
                  </button>
                  <span>{view}</span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
