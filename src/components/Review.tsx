import { useMemo } from 'react'
import { Check, MessageSquareText, X } from 'lucide-react'
import { changes, compare } from '../../core/review.ts'
import type { Session } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { Markdown } from './Transcript'
import { Button } from './ui/button'
import './review.css'

export function Disagreements({ store, items }: { store: Store; items?: string[] }) {
  if (!items?.length) return null
  return (
    <aside className="disagreements" aria-label="Open disagreements">
      <h3>Open disagreements</h3>
      <ul>
        {items.map((item) => {
          const body = item.replace(/\s*(?:-\s*){3,}$/, '').trim()
          return (
            <li key={item}>
              <div className="prose">
                <Markdown text={body} />
              </div>
              <Button variant="ghost" disabled={!!store.run} onClick={() => store.discuss(body)}>
                <MessageSquareText size={15} />
                Ask the team
              </Button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}

export function useReview(s: Session) {
  const base = s.versions.at(-1)?.text || '',
    text = s.proposal?.text || ''
  return useMemo(() => {
    const hunks = compare(base, text)
    return { hunks, total: changes(hunks) }
  }, [base, text])
}

export function Review({ store }: { store: Store }) {
  const s = store.session
  const { hunks, total } = useReview(s)
  let index = -1
  return (
    <div className="paper review">
      <div className="review-head">
        <p>
          <strong>
            {total} {total === 1 ? 'change' : 'changes'}
          </strong>{' '}
          from {s.proposal!.tag.replace(/^Synthesis · /, '')}. Accept or reject each one, then save
          version {s.proposal!.number}.
        </p>
        <div>
          <Button variant="ghost" onClick={() => store.decideAll(true)}>
            Accept all
          </Button>
          <Button variant="ghost" onClick={() => store.decideAll(false)}>
            Reject all
          </Button>
        </div>
      </div>
      <Disagreements store={store} items={s.proposal!.disagreements} />
      <div className="document prose">
        {hunks.map((hunk, i) => {
          if ('same' in hunk)
            return (
              <div className="unchanged" key={i}>
                <Markdown text={hunk.same.join('\n\n')} session={s} />
              </div>
            )
          const n = ++index,
            accepted = s.decisions?.[n] !== false
          return (
            <section
              key={i}
              className={'change ' + (accepted ? 'accepted' : 'rejected')}
              aria-label={'Change ' + (n + 1) + ' of ' + total}
            >
              {hunk.removed.length > 0 && (
                <div className="removed" aria-label="Removed">
                  <Markdown text={hunk.removed.join('\n\n')} session={s} />
                </div>
              )}
              {hunk.added.length > 0 && (
                <div className="added" aria-label="Added">
                  <Markdown text={hunk.added.join('\n\n')} session={s} />
                </div>
              )}
              <div className="change-actions" role="group" aria-label={'Change ' + (n + 1)}>
                <button aria-pressed={accepted} onClick={() => store.decide(n, true)}>
                  <Check size={14} />
                  Accept
                </button>
                <button aria-pressed={!accepted} onClick={() => store.decide(n, false)}>
                  <X size={14} />
                  Reject
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
