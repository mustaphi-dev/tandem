import { linkAttachment, readAttachment } from '../../core/attachments.ts'
import type { Agent, Attachment, Context as Shared, Role } from '../../core/types.ts'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FileText, Link2, Plus, X } from 'lucide-react'
import type { Store } from '../store.ts'
import { accessOf } from '../session.ts'
import { roles, titleFrom } from '../workspace.js'
import { imageSource } from '../../core/images.ts'
import { encodeImage } from '../images.ts'
import { Avatar } from './Avatar'
import { Button, IconButton } from './ui/button'
import './attachments.css'
import './context.css'

const maxFiles = 4
// The maxLength values match the guest /draft limits in draftFields (server/api.ts).

type RowProps = { store: Store; agent: Agent; open: boolean; toggle: () => void }
// One model and the part it plays. Any name works; the presets only save typing.
function Member({ store, agent, open, toggle }: RowProps) {
  const s = store.session
  const { handle, family } = agent
  const job = s.roles[handle] || { name: '', task: '' }
  const typed = job.name.trim().toLowerCase()
  const presets = Object.entries(roles).filter(
    ([name]) => !typed || Object.hasOwn(roles, job.name) || name.toLowerCase().includes(typed),
  )
  function patch(next: Role) {
    s.roles = { ...s.roles, [handle]: next }
    store.writer.modelsChanged(s)
    store.save(s)
  }
  return (
    <li>
      <button className="member" aria-expanded={open} onClick={toggle}>
        <Avatar family={family} />
        <span className="truncate">{handle}</span>
        <small className="truncate">{job.name || 'No role'}</small>
        <ChevronDown />
      </button>
      {open && (
        <div className="member-role">
          <input
            aria-label={'Role for ' + handle}
            placeholder="Type any role, such as travel agent"
            maxLength={50}
            value={job.name}
            onChange={(e) => patch({ ...job, name: e.target.value })}
          />
          {!!presets.length && (
            <div className="presets">
              {presets.map(([name, task]) => (
                <button
                  key={name}
                  aria-pressed={name === job.name}
                  onClick={() => patch(name === job.name ? { name: '', task: '' } : { name, task })}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {(job.name || job.task) && (
            <textarea
              aria-label={'What ' + handle + ' should do'}
              placeholder="What it should do (optional)"
              rows={2}
              maxLength={750}
              value={job.task}
              onChange={(e) => patch({ ...job, task: e.target.value })}
            />
          )}
        </div>
      )}
    </li>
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
    for (const item of list) {
      if (files.length >= maxFiles) {
        store.toast('Shared context holds up to ' + maxFiles + ' files.')
        break
      }
      try {
        const read = await readAttachment(item, encodeImage)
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
  function toggle(handle: string) {
    store.activeRole = open === handle ? '' : handle
    setOpen(store.activeRole)
  }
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
              {s.team.map((agent) => (
                <Member
                  key={agent.handle}
                  store={store}
                  agent={agent}
                  open={open === agent.handle}
                  toggle={() => toggle(agent.handle)}
                />
              ))}
            </ul>
          ) : (
            <p>Choose models to give them roles.</p>
          )}
          {s.team.length > 1 && (
            <label className="context-first">
              Answers first
              <span className="select">
                <select
                  value={s.lead}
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
