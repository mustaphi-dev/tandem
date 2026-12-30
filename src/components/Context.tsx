import { linkAttachment } from '../../core/attachments.ts'
import type { Agent, Attachment, Context as Shared, Role } from '../../core/types.ts'
import { useEffect, useId, useRef, useState, type HTMLAttributes } from 'react'
import { Check, ChevronDown, FileText, GripVertical, Link2, Plus, Search, X } from 'lucide-react'
import type { Store } from '../store.ts'
import { accessOf } from '../session.ts'
import { exactName, hasRole, member, memberNames } from '../models.ts'
import { roles, titleFrom } from '../workspace.js'
import { imageSource } from '../../core/images.ts'
import { readFile } from '../documents.ts'
import { useAnchor } from './Attachments'
import { Avatar } from './Avatar'
import { Button, IconButton } from './ui/button'
import './attachments.css'
import './context.css'

const maxFiles = 4
// The maxLength values match the guest /draft limits in draftFields (server/api.ts).

type RowProps = {
  store: Store
  agent: Agent
  // Its place in the answering order, and what moves it. Left out when there is no order.
  place?: number
  grip?: HTMLAttributes<HTMLButtonElement>
  disabled: boolean
  open: boolean
  setOpen: (open: boolean) => void
}
// One model and the part it plays, chosen in a popup like the model picker's.
function Member({ store, agent, place, grip, disabled, open, setOpen }: RowProps) {
  const s = store.session
  const { handle, family } = agent
  const name = exactName(agent)
  const job: Role = store.upcoming.roles[handle] || { name: '', task: '' }
  const row = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const id = useId()
  useAnchor(popup, row, open, true, true)
  const patch = (next: Role) => store.setRole(s, handle, next)
  return (
    <li style={{ order: place }}>
      {place && !disabled && (
        <button
          type="button"
          className="member-grip"
          title="Drag to change who answers when"
          aria-label={'Move ' + name + ', answers ' + place + '. Use the up and down arrow keys.'}
          {...grip}
        >
          <GripVertical size={14} />
        </button>
      )}
      <button
        ref={row}
        className="member"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        popoverTarget={id}
        onClick={(e) => {
          e.preventDefault()
          setOpen(!open)
        }}
      >
        {place && <span className="member-place">{place}</span>}
        <Avatar family={family} />
        <span className="truncate" title={name}>
          {name}
        </span>
        <small className="truncate">{job.name || 'No role'}</small>
        <ChevronDown />
      </button>
      {hasRole(job) && (
        <textarea
          className="member-task"
          aria-label={'What ' + name + ' should do'}
          placeholder="Add what it should do"
          rows={1}
          maxLength={750}
          value={job.task}
          disabled={disabled}
          onChange={(e) => patch({ ...job, task: e.target.value })}
          onBlur={() => void store.placeRoles(s)}
        />
      )}
      {open && (
        <div
          popover="auto"
          id={id}
          ref={popup}
          role="dialog"
          aria-label={'Role for ' + name}
          className="attachment-flyout role-picker"
          onToggle={(e) => {
            if (e.newState === 'closed') setOpen(false)
          }}
        >
          <RolePicker
            job={job}
            choose={(next) => {
              if (next) {
                patch(next)
                void store.placeRoles(s)
              }
              setOpen(false)
              row.current?.focus()
            }}
          />
        </div>
      )}
    </li>
  )
}

// Any name works as a role. The presets also bring a description. `choose()` closes without a change.
function RolePicker({ job, choose }: { job: Role; choose: (next?: Role) => void }) {
  const current = job.name
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  // autoFocus would run while the popup is still hidden, and do nothing.
  useEffect(() => {
    if (matchMedia('(pointer:fine)').matches) list.current?.querySelector('input')?.focus()
  }, [])
  const typed = query.trim()
  const names = Object.keys(roles)
  if (current && !names.includes(current)) names.unshift(current)
  const found = names.filter((name) => name.toLowerCase().includes(typed.toLowerCase()))
  const own = typed && !names.some((name) => name.toLowerCase() === typed.toLowerCase())
  const task = (name: string) => roles[name as keyof typeof roles] || ''
  return (
    <div
      ref={list}
      className="team-picker"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          return choose()
        }
        const stops = Array.from(
          list.current!.querySelectorAll<HTMLElement>('input, .pick-row > button'),
        )
        const at = stops.indexOf(e.target as HTMLElement)
        if (e.key === 'Enter' && !at && typed) {
          e.preventDefault()
          stops[1]?.click()
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          stops[Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1))]?.focus()
        }
      }}
    >
      <label className="pick-filter">
        <Search className="icon" size={16} />
        <input
          type="search"
          aria-label="Find a role or type your own"
          placeholder="Find a role or type your own"
          maxLength={50}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="pick-list">
        {found.map((name) => (
          <div className="pick-row" key={name}>
            <button
              aria-pressed={name === current}
              title={task(name)}
              onClick={() => choose(name === current ? undefined : { name, task: task(name) })}
            >
              <span className="pick-name">
                <b className="truncate">{name}</b>
                <small className="truncate">{task(name)}</small>
              </span>
              {name === current && <Check size={16} />}
            </button>
          </div>
        ))}
        {own && (
          <div className="pick-row">
            <button onClick={() => choose({ name: typed, task: '' })}>
              <Plus size={16} />
              <span className="truncate">Use “{typed}”</span>
            </button>
          </div>
        )}
      </div>
      {hasRole(job) && (
        <div className="pick-foot">
          <button data-pick="clear" onClick={() => choose({ name: '', task: '' })}>
            Remove role
          </button>
        </div>
      )}
    </div>
  )
}

export function ContextPanel({ store }: { store: Store }) {
  const s = store.session
  const view = accessOf(s) === 'view'
  const [draft, setDraft] = useState<Shared>(s.context)
  const [link, setLink] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const full = (draft.files?.length || 0) >= maxFiles
  const timer = useRef(0)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setDraft(s.context)
    setLink(null)
  }, [s.id])
  useEffect(
    () => () => {
      if (!timer.current) return
      clearTimeout(timer.current)
      store.save(s)
    },
    [s, store],
  )
  function commit(next: Shared) {
    const files = next.files?.length ? next.files : undefined
    const packed = { ...next, files }
    setDraft(packed)
    s.context = packed
    if (s.title === 'New session' && packed.brief.trim()) s.title = titleFrom(packed.brief)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => store.save(s), 400)
  }
  function patch(part: Partial<Shared>) {
    commit({ ...draft, ...part, files: draft.files })
  }
  async function addFiles(list: FileList | File[]) {
    if (view) return
    const files = [...(draft.files || [])]
    // A copy: the picker empties its own list as soon as it is reset.
    for (const item of [...list]) {
      if (files.length >= maxFiles) {
        store.toast('Shared context holds up to ' + maxFiles + ' files.')
        break
      }
      try {
        const read = await readFile(item)
        files.push(read.item)
        if (read.data) {
          s.images = { ...s.images, [read.item.id]: read.data }
        }
      } catch (e) {
        store.toast((e as Error).message)
      }
    }
    commit({ ...draft, files })
  }
  function addLink() {
    if (view || !link?.trim()) return
    const files = [...(draft.files || [])]
    if (files.length >= maxFiles)
      return store.toast('Shared context holds up to ' + maxFiles + ' files.')
    try {
      files.push(linkAttachment(link))
      setLink(null)
      commit({ ...draft, files })
    } catch (e) {
      store.toast((e as Error).message)
    }
  }
  function remove(item: Attachment) {
    const files = (draft.files || []).filter((file) => file.id !== item.id)
    const stillUsed = [s, ...s.messages].some((turn) =>
      turn.attachments?.some((file) => file.id === item.id),
    )
    if (!stillUsed && s.images && item.kind === 'image') delete s.images[item.id]
    commit({ ...draft, files })
  }
  // Older sessions can hold an audience and constraints. They stay editable until they are empty.
  const [older] = useState(() => ({
    audience: !!s.context.audience,
    constraints: !!s.context.constraints,
  }))
  const [open, setOpen] = useState(store.activeRole)
  useEffect(() => setOpen(store.activeRole), [store.activeRole])
  function show(handle: string) {
    store.activeRole = handle
    setOpen(handle)
  }
  // In Parallel everyone answers at once, so there is no order to show or set.
  const next = store.upcoming
  const ordered = next.team.length > 1 && s.mode !== 'Parallel'
  const { team } = next
  // The order while a row is dragged. The rows are only drawn in it: moving them would end the drag.
  const [moving, setMoving] = useState<{ handle: string; order: string[] }>()
  const order: string[] = moving?.order ?? memberNames(next)
  const list = useRef<HTMLUListElement>(null)
  const placed = (handle: string, at: number) => {
    const rest = order.filter((name) => name !== handle)
    return [...rest.slice(0, at), handle, ...rest.slice(at)]
  }
  const grip = (handle: string): HTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: (e) => {
      if (e.button) return
      e.currentTarget.setPointerCapture(e.pointerId)
      setMoving({ handle, order })
    },
    onPointerMove: (e) => {
      if (moving?.handle !== handle) return
      const above = [...list.current!.children].filter((row, i) => {
        const { top, height } = row.getBoundingClientRect()
        return team[i].handle !== handle && top + height / 2 < e.clientY
      })
      setMoving({ handle, order: placed(handle, above.length) })
    },
    onPointerUp: () => {
      if (moving && order.join() !== memberNames(next).join()) store.move(s, order)
      setMoving(undefined)
    },
    onPointerCancel: () => setMoving(undefined),
    onKeyDown: (e) => {
      const step = { ArrowUp: -1, ArrowDown: 1 }[e.key]
      if (!step) return
      e.preventDefault()
      const at = order.indexOf(handle) + step
      if (at < 0 || at >= order.length) return
      const button = e.currentTarget
      store.move(s, placed(handle, at))
      requestAnimationFrame(() => button.focus())
    },
  })
  return (
    <>
      <header className="doc-head">
        <h2>Shared context</h2>
        <span className="spacer" />
        <IconButton
          label="Close shared context"
          className="iconbtn close-doc"
          onClick={() => store.showContext(false)}
        >
          <X />
        </IconButton>
      </header>
      <div
        className={'context-panel' + (over ? ' over' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          if (!view && e.dataTransfer.types.includes('Files')) setOver(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files)
        }}
      >
        <textarea
          className="context-note"
          aria-label="Note for every model"
          maxLength={8000}
          value={draft.brief}
          disabled={view}
          placeholder="Anything every model should know. What you’re doing, what you like, what to avoid."
          onChange={(e) => patch({ brief: e.target.value })}
        />
        {older.audience && (
          <label className="context-older">
            Audience
            <textarea
              rows={1}
              maxLength={2000}
              value={draft.audience}
              disabled={view}
              onChange={(e) => patch({ audience: e.target.value })}
            />
          </label>
        )}
        {older.constraints && (
          <label className="context-older">
            Constraints
            <textarea
              rows={1}
              maxLength={4000}
              value={draft.constraints}
              disabled={view}
              onChange={(e) => patch({ constraints: e.target.value })}
            />
          </label>
        )}
        <section aria-labelledby="context-models">
          <div className="context-title">
            <h3 id="context-models">Models</h3>
            <IconButton
              label="Choose models"
              disabled={view}
              onClick={() => {
                // On a phone the message box, where models are chosen, is behind this panel.
                if (matchMedia('(max-width:820px)').matches) store.contextOpen = false
                store.picker = ''
                store.refresh()
              }}
            >
              <Plus />
            </IconButton>
          </div>
          {team.length ? (
            <ul className={'members' + (moving ? ' moving' : '')} ref={list}>
              {team.map((agent) => (
                <Member
                  key={agent.handle}
                  store={store}
                  agent={agent}
                  place={ordered ? order.indexOf(agent.handle) + 1 : undefined}
                  grip={grip(agent.handle)}
                  disabled={view}
                  open={open === agent.handle}
                  setOpen={(next) => show(next ? agent.handle : '')}
                />
              ))}
            </ul>
          ) : (
            <p>Choose models to give them roles.</p>
          )}
          {ordered && !view && <p>They answer from top to bottom. Drag to change the order.</p>}
        </section>
        <section aria-labelledby="context-files">
          <div className="context-title">
            <h3 id="context-files">Files</h3>
            <IconButton
              label="Add a link"
              aria-expanded={link !== null}
              disabled={view || full}
              onClick={() => setLink(link === null ? '' : null)}
            >
              <Link2 />
            </IconButton>
            <IconButton label="Add files" disabled={view || full} onClick={() => file.current?.click()}>
              <Plus />
            </IconButton>
          </div>
          <input
            ref={file}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files)
              e.target.value = ''
            }}
          />
          {link !== null && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                addLink()
              }}
            >
              <input
                autoFocus
                value={link}
                placeholder="Paste a link"
                aria-label="Link"
                onChange={(e) => setLink(e.target.value)}
              />
              <Button type="submit" disabled={!link.trim()}>
                Add
              </Button>
              <p>Models see the address, not the page behind it.</p>
            </form>
          )}
          {draft.files?.length ? (
            <ul className="context-files">
              {draft.files.map((item) => (
                <li key={item.id}>
                  {item.kind === 'image' ? (
                    <img alt="" src={imageSource(s, item.id)} />
                  ) : (
                    <span className="item-symbol">
                      {item.kind === 'link' ? <Link2 /> : <FileText />}
                    </span>
                  )}
                  <span className="truncate" title={item.name}>
                    {item.name}
                  </span>
                  <IconButton label={'Remove ' + item.name} disabled={view} onClick={() => remove(item)}>
                    <X />
                  </IconButton>
                </li>
              ))}
            </ul>
          ) : (
            link === null && <p>Drop files here to share them with every model.</p>
          )}
          {full && <p>{maxFiles} is the most this holds.</p>}
        </section>
      </div>
    </>
  )
}
