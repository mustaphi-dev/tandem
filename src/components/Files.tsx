import { useState } from 'react'
import { ChevronLeft, Menu, Search, Trash2 } from 'lucide-react'
import { canDelete, savedFiles, type Saved } from '../../core/files.ts'
import type { Store } from '../store.ts'
import { FileInfo, FilePreview } from './Attachments'
import { Button, IconButton } from './ui/button'
import { Dialog } from './ui/dialog'
import './files.css'

const kinds = { All: '', Photos: 'image', Documents: 'file', Data: 'chart', Links: 'link' }
type Kind = keyof typeof kinds
const key = (copies: Saved[]) => copies[0].session.id + copies[0].item.id
const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(new Date(time).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })

/** Every file in the workspace, each listed once however often it was used. */
export function Files({ store }: { store: Store }) {
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<Kind>('All')
  const [limit, setLimit] = useState(100)
  const [picked, setPicked] = useState<string[]>([])
  const [open, setOpen] = useState<Saved[]>()
  const [removing, setRemoving] = useState<Saved[][]>()
  const [busy, setBusy] = useState(false)
  const all = savedFiles(store.db.sessions)
  const word = search.toLowerCase().trim()
  const found = all.filter(
    (copies) =>
      (!kinds[kind] || copies[0].item.kind === kinds[kind]) &&
      copies.some((f) => (f.item.name + ' ' + f.session.title).toLowerCase().includes(word)),
  )
  const mine = (copies: Saved[]) => copies.some((f) => canDelete(f, store.db.user))
  // Only what is on screen, so a filter never hides something about to be deleted.
  const chosen = found.filter((copies) => picked.includes(key(copies)) && mine(copies))
  const from = (copies: Saved[]) =>
    copies[0].session.title + (copies.length > 1 ? ' and ' + (copies.length - 1) + ' more' : '')
  return (
    <section id="files" aria-label="Files">
      <header className="hub-nav">
        <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
          <Menu />
        </IconButton>
        <Button
          variant="ghost"
          className="back-session"
          aria-label="Back to workspace"
          onClick={store.back}
        >
          <ChevronLeft size={17} />
          <span className="truncate">Workspace</span>
        </Button>
      </header>
      <div className="hub-view">
        <div className="hub-heading">
          <h1>Files</h1>
        </div>
        {!all.length ? (
          <p className="catalog-empty">Files you add to a session appear here.</p>
        ) : (
          <>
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
            {!found.length && <p className="catalog-empty">No matching files</p>}
            <ul className={'files' + (chosen.length ? ' picking' : '')}>
              {found.slice(0, limit).map((copies) => {
                const { session, item, time } = copies[0]
                const id = key(copies)
                return (
                  <li key={id}>
                    {mine(copies) ? (
                      <input
                        type="checkbox"
                        aria-label={'Select ' + item.name}
                        checked={picked.includes(id)}
                        onChange={(e) =>
                          setPicked(e.target.checked ? [...picked, id] : picked.filter((x) => x !== id))
                        }
                      />
                    ) : (
                      <span />
                    )}
                    <button className="file-row" onClick={() => setOpen(copies)}>
                      <FileInfo item={item} session={session} />
                      <span className="truncate from">{from(copies)}</span>
                      <time>{time ? day(time) : ''}</time>
                    </button>
                    {mine(copies) && (
                      <IconButton label={'Delete ' + item.name} onClick={() => setRemoving([copies])}>
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                )
              })}
            </ul>
            {found.length > limit && (
              <Button variant="outline" onClick={() => setLimit(limit + 100)}>
                Show more
              </Button>
            )}
          </>
        )}
      </div>
      {open && (
        <Dialog title={open[0].item.name} close={() => setOpen(undefined)} wide>
          <div className="modal-body file-view">
            <FilePreview item={open[0].item} session={open[0].session} />
            <ul>
              {open.map((f) => (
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
              {removing.length > 1 ? 'They’re' : 'It’s'} removed from every message and draft too. This
              can’t be undone.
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
