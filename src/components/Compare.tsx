import { ChevronRight } from 'lucide-react'
import type { Comparison, Turn } from '../../core/types.ts'
import { Avatar } from './Avatar'
import { AIBadge } from './AIBadge'
import './compare.css'

type Reply = Pick<Turn, 'id' | 'author' | 'family'>
type Props = {
  messages: Reply[]
  turn: Reply
  value: Comparison
  onJump: (id: string) => void
  // Left out where nobody can send a message.
  settle?: (point: string) => void
  busy?: boolean
  // The name shown for a model. A published page already holds those.
  label?: (name: string) => string
}

// Models that hold the same view stand together on one side.
function sides(views: Comparison['differ'][number]['views']) {
  const groups = new Map<string, string[]>()
  for (const { name, view } of views) groups.set(view, [...(groups.get(view) || []), name])
  return [...groups]
}

export function Compare({ messages, turn, value: { differ }, onJump, settle, busy, label = (name) => name }: Props) {
  const round = messages.slice(0, messages.indexOf(turn) + 1)
  const reply = (name: string) => round.findLast((m) => m.author === name)
  const faces = (names: string[]) => (
    <span className="faces">
      {names.map((name) => (
        <Avatar key={name} family={reply(name)?.family || name} />
      ))}
    </span>
  )
  return (
    <section className="compare" aria-label="Where they differ">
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
                      title={'Go to ' + label(name) + '’s reply'}
                      onClick={() => {
                        const found = reply(name)
                        if (found) onJump(found.id)
                      }}
                    >
                      <Avatar family={reply(name)?.family || name} />
                      {label(name)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {settle && (
            <button
              type="button"
              className="settle"
              disabled={busy}
              title="Ask the models to settle this"
              onClick={() => settle(point)}
            >
              Settle this
            </button>
          )}
        </details>
      ))}
    </section>
  )
}
