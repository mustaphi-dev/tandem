import { useRef, useState } from 'react'
import { FileText, Plus, Search, Trash2 } from 'lucide-react'
import { canDelete, lastUsed, savedFiles, savedSyntheses, type Saved } from '../../core/files.ts'
import { textTypes } from '../../core/attachments.ts'
import { documentTypes } from '../documents.ts'
import { fileTypes } from '../images.ts'
import type { Store } from '../store.ts'
import { AIBadge } from './AIBadge'
import { FileInfo, FilePreview } from './Attachments'
import { Empty } from './Empty'
import { HubHead } from './HubHead'
import { Button, IconButton } from './ui/button'
import { Dialog } from './ui/dialog'
import './files.css'

const kinds = {
  All: '',
  Photos: 'image',
  Documents: 'file',
  Data: 'chart',
  Links: 'link',
  Syntheses: 'synthesis',
}
type Kind = keyof typeof kinds
const key = (copies: Saved[]) => copies[0].session.id + copies[0].item.id
const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(new Date(time).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })

/** Every file in the workspace, each listed once however often it was used, and every synthesis. */
export function Files({ store }: { store: Store }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<Kind>('All')
  const [limit, setLimit] = useState(100)
  const [picked, setPicked] = useState<string[]>([])
  const [open, setOpen] = useState<Saved[]>()
  const [removing, setRemoving] = useState<Saved[][]>()
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // A touch screen has no pointer to show the tick boxes, so holding a file selects it.
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = useRef(false)
  const touch = useRef(false)
  const toggle = (id: string) =>
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))
  async function add(files: File[]) {
    if (!files.length || adding) return
    setAdding(true)
    await store.addFiles(files)
    setAdding(false)
  }
  const all = savedFiles([...store.openSessions, ...store.db.files])
  const written = savedSyntheses(store.openSessions)
  const word = search.toLowerCase().trim()
  const found = all.filter(
    (copies) =>
      (!kinds[kind] || copies[0].item.kind === kinds[kind]) &&
      copies.some((f) => (f.item.name + ' ' + f.session.title).toLowerCase().includes(word)),
  )
  const drafts = written.filter(
    (d) =>
      (!kinds[kind] || kind === 'Syntheses') &&
      (d.name + ' ' + d.session.title).toLowerCase().includes(word),
  )
  const rows = [
    ...found.map((copies) => ({ copies, at: lastUsed(copies) })),
    ...drafts.map((draft) => ({ draft, at: draft.version.time })),
  ].sort((a, b) => b.at - a.at)
  const mine = (copies: Saved[]) => copies.some((f) => canDelete(f, store.db.user))
  // Only what is on screen, so a filter never hides something about to be deleted.
  const chosen = found.filter((copies) => picked.includes(key(copies)) && mine(copies))
  // The chats a file is used in. One added here may be in none.
  const chats = (copies: Saved[]) => copies.filter((f) => !f.session.library)
  function from(copies: Saved[]) {
    const [first, ...rest] = chats(copies)
    return first ? first.session.title + (rest.length ? ' and ' + rest.length + ' more' : '') : ''
  }
  const empty = !all.length && !written.length
  const addButton = (
    <Button disabled={adding} onClick={() => input.current?.click()}>
      <Plus size={16} />
      {adding ? 'Adding…' : 'Add files'}
    </Button>
  )
  return (
    <section
      id="files"
      aria-label="Files"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        void add([...e.dataTransfer.files])
      }}
    >
      <header className="hub-top">
        <div className="hub-bar">
          <HubHead store={store} title="Files">
            {!empty && addButton}
          </HubHead>
          {!empty && (
            <div className="hub-tools">
              <label className="model-search">
                <Search className="icon" size={17} />
                <input
                  type="search"
                  aria-label="Search files and sessions"
                  placeholder="Search files"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
            </div>
          )}
          <input
            ref={input}
            type="file"
            multiple
            hidden
            aria-label="Add files"
            accept={fileTypes + ',' + documentTypes + ',' + textTypes}
            onChange={(e) => {
              void add([...(e.target.files || [])])
              e.target.value = ''
            }}
          />
        </div>
      </header>
      <div className="hub-scroll">
        <div className="hub-view">
          {empty ? (
            <Empty kind="circle" title={['You bring the files.', 'They do the reading.']}>
              <p>Add files here to use them in any chat. Syntheses you save appear here too.</p>
              {addButton}
            </Empty>
          ) : (
            <>
              <div className="files-bar">
                {chosen.length ? (
                  <>
                    <span role="status">{chosen.length} selected</span>
                    <Button variant="ghost" onClick={() => setPicked([])}>
                      Clear
                    </Button>
                    <Button variant="outline" onClick={() => setRemoving(chosen)}>
                      <Trash2 size={16} /> Delete
                    </Button>
                  </>
                ) : (
                  <div className="hub-filter" role="group" aria-label="Type">
                    {(Object.keys(kinds) as Kind[]).map((name) => (
                      <button key={name} aria-pressed={kind === name} onClick={() => setKind(name)}>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!rows.length && <p className="catalog-empty">No matching files</p>}
              <ul className={'files' + (chosen.length ? ' picking' : '')}>
                {rows.slice(0, limit).map((row) => {
                  if ('draft' in row) {
                    const { session, version, name, format, ai } = row.draft
                    return (
                      <li key={session.id}>
                        <span />
                        <button className="file-row" onClick={() => store.openSynthesis(session)}>
                          <span className="item-symbol">
                            <FileText />
                          </span>
                          <span className="file-info">
                            <span className="truncate">{name}</span>
                            <small>
                              {format} {ai && <AIBadge />}
                            </small>
                          </span>
                          <span className="truncate from">
                            {session.title !== name && session.title}
                          </span>
                          <time>{version.time ? day(version.time) : ''}</time>
                        </button>
                      </li>
                    )
                  }
                  const { copies } = row
                  const { session, item, time } = copies[0]
                  const id = key(copies)
                  return (
                    <li key={id}>
                      {mine(copies) ? (
                        <input
                          type="checkbox"
                          aria-label={'Select ' + item.name}
                          checked={picked.includes(id)}
                          onChange={() => toggle(id)}
                        />
                      ) : (
                        <span />
                      )}
                      <button
                        className="file-row"
                        onPointerDown={(e) => {
                          clearTimeout(hold.current)
                          held.current = false
                          touch.current = e.pointerType === 'touch'
                          if (!touch.current || !mine(copies)) return
                          hold.current = setTimeout(() => {
                            held.current = true
                            toggle(id)
                          }, 450)
                        }}
                        onPointerUp={() => clearTimeout(hold.current)}
                        onPointerCancel={() => clearTimeout(hold.current)}
                        onContextMenu={(e) => touch.current && e.preventDefault()}
                        onClick={() => {
                          // The tap that ends a hold already selected the file.
                          if (held.current) held.current = false
                          else if (touch.current && chosen.length && mine(copies)) toggle(id)
                          else setOpen(copies)
                        }}
                      >
                        <FileInfo item={item} session={session} />
                        <span className="truncate from">{from(copies)}</span>
                        <time>{time ? day(time) : ''}</time>
                      </button>
                      {mine(copies) && (
                        <IconButton
                          label={'Delete ' + item.name}
                          onClick={() => setRemoving([copies])}
                        >
                          <Trash2 />
                        </IconButton>
                      )}
                    </li>
                  )
                })}
              </ul>
              {rows.length > limit && (
                <Button variant="outline" onClick={() => setLimit(limit + 100)}>
                  Show more
                </Button>
              )}
            </>
          )}
        </div>
      </div>
      {open && (
        <Dialog title={open[0].item.name} close={() => setOpen(undefined)} wide>
          <div className="modal-body file-view">
            <FilePreview item={open[0].item} session={open[0].session} />
            <ul>
              {chats(open).map((f) => (
                <li key={f.session.id + f.item.id}>
                  <Button variant="outline" onClick={() => store.use(f.session)}>
                    <span className="truncate">Open {f.session.title}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </Dialog>
      )}
      {removing && (
        <Dialog
          title={
            removing.length > 1
              ? 'Delete ' + removing.length + ' files?'
              : 'Delete “' + removing[0][0].item.name + '”?'
          }
          role="alertdialog"
          close={() => !busy && setRemoving(undefined)}
        >
          <div className="modal-body">
            <p>
              {removing.length > 1 ? 'They’re' : 'It’s'} removed from every message and draft too.
              This can’t be undone.
              {removing.flat().some((f) => f.session.guest) &&
                ' In a session shared with you, only the messages you sent change.'}
            </p>
            <div className="files-confirm">
              <Button variant="outline" disabled={busy} onClick={() => setRemoving(undefined)}>
                Cancel
              </Button>
              <Button
                className="danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  await store.deleteFile(removing.flat())
                  setBusy(false)
                  setRemoving(undefined)
                  setPicked([])
                }}
              >
                {busy ? 'Deleting…' : 'Delete'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  )
}
