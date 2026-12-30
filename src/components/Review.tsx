import { useId, useMemo } from 'react'
import { Check, MessageSquareText, X } from 'lucide-react'
import { changes, compare } from '../../core/review.ts'
import { tidyMarkdown } from '../draft-markdown.ts'
import type { Session } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { accessOf } from '../session.ts'
import { AIBadge, Markdown } from './Transcript'
import { Button } from './ui/button'
import './review.css'

export function Disagreements({ store, items }: { store: Store; items?: string[] }) {
  const heading = useId()
  if (!items?.length) return null
  const view = accessOf(store.session) === 'view'
  return (
    <aside className="disagreements" aria-labelledby={heading}>
      <h3 id={heading}>
        Open disagreements <AIBadge />
      </h3>
      <ul>
        {items.map((item) => {
          const body = item.replace(/\s*(?:-\s*){3,}$/, '').trim()
          return (
            <li key={item}>
              <div className="prose">
                <Markdown text={body} />
              </div>
              <Button
                variant="ghost"
                disabled={!!store.run || view}
                title={view ? 'You can view this session' : 'Ask the selected models'}
                onClick={() => store.discuss(body)}
              >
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
  const view = accessOf(s) === 'view'
  const { hunks, total } = useReview(s)
  const tag = s.proposal!.tag
  let index = -1
  return (
    <div className="paper review">
      <div className="review-head">
        <p>
          <strong>
            {total} {total === 1 ? 'change' : 'changes'}
          </strong>{' '}
          from {tag.replace(/^Synthesis · /, '')}
          {tag.startsWith('Synthesis') && <> <AIBadge /></>}. Choose each change, or use the buttons
          below for all of them.
        </p>
      </div>
      <Disagreements store={store} items={s.proposal!.disagreements} />
      <div className="document prose">
        {hunks.map((hunk, i) => {
          if ('same' in hunk)
            return (
              <div className="unchanged" key={i}>
                <Markdown text={tidyMarkdown(hunk.same.join('\n\n'))} session={s} />
              </div>
            )
          const n = ++index
          const decision = s.decisions?.[n]
          const state = decision === true ? 'accepted' : decision === false ? 'rejected' : 'pending'
          return (
            <section
              key={i}
              className={'change ' + state}
              aria-label={'Change ' + (n + 1) + ' of ' + total}
            >
              {hunk.removed.length > 0 && (
                <div className="removed" aria-label="Removed">
                  <Markdown text={tidyMarkdown(hunk.removed.join('\n\n'))} session={s} />
                </div>
              )}
              {hunk.added.length > 0 && (
                <div className="added" aria-label="Added">
                  <Markdown text={tidyMarkdown(hunk.added.join('\n\n'))} session={s} />
                </div>
              )}
              <div className="change-actions" role="group" aria-label={'Change ' + (n + 1)}>
                <button
                  aria-pressed={decision === true}
                  disabled={view}
                  onClick={() => store.decide(n, true)}
                >
                  <Check size={14} />
                  Accept
                </button>
                <button
                  aria-pressed={decision === false}
                  disabled={view}
                  onClick={() => store.decide(n, false)}
                >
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
