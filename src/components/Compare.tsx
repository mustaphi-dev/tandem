import { Check, ChevronRight } from 'lucide-react'
import { current } from '../../core/turns.ts'
import type { Comparison, Turn } from '../../core/types.ts'
import { accessOf } from '../session.ts'
import type { Store } from '../store.ts'
import { Avatar } from './Avatar'
import { AIBadge } from './Transcript'
import './compare.css'

type Props = { store: Store; turn: Turn; value: Comparison; onJump: (id: string) => void }

// Models that hold the same view stand together on one side.
function sides(views: Comparison['differ'][number]['views']) {
  const groups = new Map<string, string[]>()
  for (const { name, view } of views) groups.set(view, [...(groups.get(view) || []), name])
  return [...groups]
}

export function Compare({ store, turn, value: { agree, differ }, onJump }: Props) {
  const messages = current(store.session.messages)
  const round = messages.slice(0, messages.indexOf(turn) + 1)
  const replies = round.slice(round.findLastIndex((m) => m.author === 'You') + 1)
  const models = new Set(replies.map((m) => m.author)).size
  const reply = (name: string) => round.findLast((m) => m.author === name)
  const faces = (names: string[]) => (
    <span className="faces">
      {names.map((name) => (
        <Avatar key={name} family={reply(name)?.family || name} />
      ))}
    </span>
  )
  return (
    <section className="compare" aria-label="Where they agree and differ">
      {differ.length > 0 && (
        <>
          <h3>
            Where they differ <AIBadge />
          </h3>
          {differ.map(({ point, views }, i) => (
            <details key={point} open={!i}>
              <summary>
                <ChevronRight size={16} aria-hidden="true" />
                <span>{point}</span>
                {faces(views.map((v) => v.name))}
              </summary>
              <ul>
                {sides(views).map(([view, names]) => (
                  <li key={view}>
                    <p>{view}</p>
                    <div>
                      {names.map((name) => (
                        <button
                          key={name}
                          type="button"
                          title={'Go to ' + name + '’s reply'}
                          onClick={() => {
                            const found = reply(name)
                            if (found) onJump(found.id)
                          }}
                        >
                          <Avatar family={reply(name)?.family || name} />
                          {name}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
              {accessOf(store.session) !== 'view' && (
                <button
                  type="button"
                  className="settle"
                  disabled={!!store.run}
                  title="Ask the models to settle this"
                  onClick={() => store.discuss(point)}
                >
                  Settle this
                </button>
              )}
            </details>
          ))}
        </>
      )}
      {agree.length > 0 && (
        <>
          <h3>Where they agree {!differ.length && <AIBadge />}</h3>
          <ul className="agree">
            {agree.map(({ point, names }) => (
              <li key={point}>
                <Check size={16} aria-hidden="true" />
                <span>{point}</span>
                {/* No logos means all of them. */}
                {names.length < models && (
                  <>
                    {faces(names)}
                    <span className="sr-only">{names.join(', ')}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
