import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { builtin, type Agent } from '../../core/types.ts'
import { connectedModels, isReady } from '../library.js'
import type { ConnectedModel, Store } from '../store.ts'
import { useAnchor } from './Attachments'
import { Avatar } from './Avatar'
import './attachments.css'
import './context.css'

type Choice = { key: string; name: string; family?: string; note?: string; pick: () => void }

// Who answers first in new sessions: a saved model, or any other model of a connected account.
export function LeadPicker({ store }: { store: Store }) {
  const { db } = store
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const id = useId()
  useAnchor(popup, button, open, false, true)
  const lead = db.library.team.find((a) => a.handle === db.defaults.lead && isReady(a, db.library))
  return (
    <span className="select">
      <button
        ref={button}
        className="lead-button"
        aria-label={'First to respond: ' + (lead?.handle || 'First selected model')}
        aria-haspopup="dialog"
        aria-expanded={open}
        popoverTarget={id}
        onClick={(e) => {
          e.preventDefault()
          setOpen(!open)
        }}
      >
        <span className="truncate">{lead?.handle || 'First selected model'}</span>
      </button>
      <ChevronDown size={16} />
      {open && (
        <div
          popover="auto"
          id={id}
          ref={popup}
          role="dialog"
          aria-label="First to respond"
          className="attachment-flyout role-picker lead-picker"
          onToggle={(e) => {
            if (e.newState === 'closed') setOpen(false)
          }}
        >
          <Choices
            store={store}
            lead={lead}
            close={() => {
              setOpen(false)
              button.current?.focus()
            }}
          />
        </div>
      )}
    </span>
  )
}

function Choices({ store, lead, close }: { store: Store; lead?: Agent; close: () => void }) {
  const { accounts, library } = store.db
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  // autoFocus would run while the popup is still hidden, and do nothing.
  useEffect(() => {
    if (matchMedia('(pointer:fine)').matches) list.current?.querySelector('input')?.focus()
  }, [])
  const source = (accountId?: string) =>
    accountId === builtin.id ? 'Included' : accounts.find((a) => a.id === accountId)?.name || ''
  const mine = library.team.filter((a) => isReady(a, library))
  const more = (connectedModels(accounts) as ConnectedModel[]).filter(
    (m) => !library.team.some((a) => a.accountId === m.accountId && a.modelId === m.modelId),
  )
  const q = query.trim().toLowerCase()
  const has = (...words: (string | undefined)[]) => words.some((word) => word?.toLowerCase().includes(q))
  const choose = (model: string | ConnectedModel) => () => {
    store.leadWith(model)
    close()
  }
  const saved: Choice[] = mine
    .filter((a) => has(a.handle, a.name, a.family, source(a.accountId)))
    .map((a) => ({
      key: a.handle,
      name: a.handle,
      family: a.family,
      note: a.name,
      pick: choose(a.handle),
    }))
  if (!q) saved.unshift({ key: '', name: 'First selected model', pick: choose('') })
  const others: Choice[] = more
    .filter((m) => has(m.name, m.family, m.provider, m.modelId, source(m.accountId)))
    .map((m) => ({
      key: m.accountId + m.modelId,
      name: m.name,
      family: m.family,
      note: source(m.accountId),
      pick: choose(m),
    }))
  const row = ({ key, name, family, note, pick }: Choice, full = false) => {
    const current = !full && key === (lead?.handle || '')
    return (
      <div className="pick-row" key={key}>
        <button aria-pressed={current} title={note ? name + ' · ' + note : name} onClick={pick}>
          {family && <Avatar family={family} />}
          <span className={'pick-name' + (full || !note ? ' full' : '')}>
            <b className="truncate">{name}</b>
            {note && <small className="truncate">{note}</small>}
          </span>
          {current && <Check size={16} />}
        </button>
      </div>
    )
  }
  return (
    <div ref={list} className="team-picker" onKeyDown={(e) => moveInList(e, list, !!q, close)}>
      <label className="pick-filter">
        <Search className="icon" size={16} />
        <input
          type="search"
          aria-label="Find a model"
          placeholder="Find a model"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="pick-list">
        {saved.map((choice) => row(choice))}
        {!!saved.length && !!others.length && <p className="pick-group">More models</p>}
        {others.map((choice) => row(choice, true))}
        {!saved.length && !others.length && <p className="pick-empty">No matching models</p>}
      </div>
    </div>
  )
}

/** Keys for a popup with a search box over a list: arrows move, Enter takes the first match. */
export function moveInList(
  e: KeyboardEvent,
  list: RefObject<HTMLDivElement | null>,
  typed: boolean,
  close: () => void,
) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    return close()
  }
  const stops = Array.from(list.current!.querySelectorAll<HTMLElement>('input, .pick-row > button'))
  const at = stops.indexOf(e.target as HTMLElement)
  if (e.key === 'Enter' && !at && typed) {
    e.preventDefault()
    stops[1]?.click()
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    stops[Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1))]?.focus()
  }
}
