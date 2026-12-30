import { linkAttachment } from '../../core/attachments.ts'
import {
  steps,
  type Agent,
  type Attachment,
  type Context as Shared,
  type Role,
  type Step,
} from '../../core/types.ts'
import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, FileText, Link2, Plus, Search, X } from 'lucide-react'
import type { Store } from '../store.ts'
import { accessOf } from '../session.ts'
import { hasRole, hasRoles, member, speakers, stepOf } from '../models.ts'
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

const stepNames: Record<Step, string> = { plan: 'Plan', research: 'Research', make: 'Make', review: 'Review' }

type RowProps = {
  store: Store
  agent: Agent
  // Its place in the answering order, when roles set one.
  place?: number
  disabled: boolean
  open: boolean
  setOpen: (open: boolean) => void
}
// One model and the part it plays, chosen in a popup like the model picker's.
function Member({ store, agent, place, disabled, open, setOpen }: RowProps) {
  const s = store.session
  const { handle, family } = agent
  const job: Role = s.roles[handle] || { name: '', task: '' }
  const read = useRef(job.task)
  const row = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const id = useId()
  useAnchor(popup, row, open, true, true)
  const patch = (next: Role) => store.setRole(s, handle, next)
  return (
    <li>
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
        <span className="truncate">{handle}</span>
        <small className="truncate">
          {job.name || 'No role'}
          {hasRole(job) && ' · ' + stepNames[stepOf(job)]}
        </small>
        <ChevronDown />
      </button>
      {hasRole(job) && (
        <textarea
          className="member-task"
          aria-label={'What ' + handle + ' should do'}
          placeholder="Add what it should do"
          rows={1}
          maxLength={750}
          value={job.task}
          disabled={disabled}
          onChange={(e) => patch({ ...job, task: e.target.value })}
          onBlur={() => {
            if (job.task === read.current && job.step) return
            read.current = job.task
            void store.placeRole(s, handle)
          }}
        />
      )}
      {open && (
        <div
          popover="auto"
          id={id}
          ref={popup}
          role="dialog"
          aria-label={'Role for ' + handle}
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
                read.current = next.task
                void store.placeRole(s, handle)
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
          <label className="role-step">
            Step
            <span className="select">
              <select
                value={stepOf(job)}
                onChange={(e) => choose({ ...job, step: e.target.value as Step, chosen: true })}
              >
                {steps.map((step) => (
                  <option key={step} value={step}>
                    {stepNames[step]}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </span>
          </label>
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
  const ordered = s.team.length > 1 && s.mode !== 'Parallel'
  const byRole = ordered && hasRoles(s)
  const team = byRole ? speakers(s).flatMap((name) => member(s, name) ?? []) : s.team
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
          {s.team.length ? (
            <ul className="members">
              {team.map((agent, i) => (
                <Member
                  key={agent.handle}
                  store={store}
                  agent={agent}
                  place={byRole ? i + 1 : undefined}
                  disabled={view}
                  open={open === agent.handle}
                  setOpen={(next) => show(next ? agent.handle : '')}
                />
              ))}
            </ul>
          ) : (
            <p>Choose models to give them roles.</p>
          )}
          {ordered && !byRole && (
            <label className="context-first">
              Answers first
              <span className="select">
                <select
                  value={s.lead}
                  disabled={view}
                  onChange={(e) => {
                    s.lead = e.target.value
                    store.writer.modelsChanged(s)
                    store.save(s)
                  }}
                >
                  {s.team.map(({ handle }) => (
                    <option key={handle}>{handle}</option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </span>
            </label>
          )}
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
