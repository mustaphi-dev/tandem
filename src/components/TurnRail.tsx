import { useEffect, useRef, useState } from 'react'
import { currentTurn, feedPin } from '../feed.ts'

/**
 * One line per message sent. Hover, click or Enter opens the list; choosing a row goes to that message.
 * ponytail: lines shrink to share the height, so past about 150 messages they merge. The list still scrolls.
 */
export function TurnRail({
  turns,
  onJump,
}: {
  turns: { id: string; label: string }[]
  onJump: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState(turns.length - 1)
  const nav = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  // The row just chosen stays current, even when the feed is too short to bring it to the top.
  const chosen = useRef<number | null>(null)
  const ids = turns.map((turn) => turn.id).join()
  useEffect(() => {
    const feed = document.getElementById('feed')
    if (!feed) return
    chosen.current = null
    const read = () => {
      if (chosen.current !== null) return
      const tops = ids.split(',').map((id) => document.getElementById('turn-' + id)?.offsetTop ?? 0)
      const end = feed.scrollHeight - feed.scrollTop - feed.clientHeight < feedPin
      setCurrent(end ? tops.length - 1 : currentTurn(tops, feed.scrollTop + feed.clientHeight / 3))
    }
    const release = () => {
      chosen.current = null
    }
    const abort = new AbortController()
    const passive = { signal: abort.signal, passive: true }
    read()
    feed.addEventListener('scroll', read, passive)
    for (const type of ['wheel', 'pointerdown', 'keydown']) feed.addEventListener(type, release, passive)
    return () => abort.abort()
  }, [ids])
  useEffect(() => {
    if (!open) return
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (nav.current?.contains(document.activeElement)) trigger.current?.focus()
      setOpen(false)
    }
    addEventListener('keydown', escape, true)
    return () => removeEventListener('keydown', escape, true)
  }, [open])
  if (turns.length < 2) return null
  return (
    <nav
      ref={nav}
      className="rail"
      aria-label="Messages sent"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="rail-lines"
        aria-label="Go to a message"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {turns.map((turn, i) => (
          <span key={turn.id} className={i === current ? 'on' : undefined} />
        ))}
      </button>
      {open && (
        <ol className="rail-list">
          {turns.map((turn, i) => (
            <li key={turn.id}>
              <button
                type="button"
                aria-current={i === current ? 'true' : undefined}
                onClick={() => {
                  chosen.current = i
                  setCurrent(i)
                  onJump(turn.id)
                  if (matchMedia('(hover: none)').matches) setOpen(false)
                }}
              >
                <span>{turn.label}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </nav>
  )
}
