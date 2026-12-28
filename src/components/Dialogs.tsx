import { current } from '../../core/turns.ts'
import { savedCover, coverSource } from '../../core/images.ts'
import { useRef, useState, type ReactNode } from 'react'
import {
  AtSign,
  BookOpen,
  Check,
  ChevronRight,
  Columns3,
  FilePenLine,
  Globe,
  MessagesSquare,
  Mic,
  Paperclip,
  Scale,
  Search,
  Slash,
  Trash2,
} from 'lucide-react'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { AIBadge, Markdown } from './Transcript'
import { DeleteActions } from './SessionMenu'
import type { Version } from '../../core/types.ts'
import type { Store } from '../store.ts'
import { accessOf } from '../session.ts'
import { modes } from '../workspace.js'
import { guide, shortcutGroups } from '../panels.js'

const guideIcons = {
  AtSign,
  BookOpen,
  Columns3,
  FilePenLine,
  Globe,
  MessagesSquare,
  Mic,
  Paperclip,
  Scale,
  Slash,
}
const titles = {
  mode: 'Collaboration mode',
  search: 'Search sessions',
  history: 'Version history',
  confirm: 'Send to OpenRouter?',
  help: 'Help & shortcuts',
  importInfo: 'Import details',
  lock: 'Locked sessions',
}
export function Dialogs({ store }: { store: Store }) {
  const { modal, session: s, message: m, confirmation: c } = store,
    latest = s.versions.at(-1)
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [removing, setRemoving] = useState<Version>()
  const busy = !!store.run || s.workingDraft !== undefined || !!s.proposal
  const [help, setHelp] = useState('Shortcuts')
  if (!modal) return null
  const close = () => store.show(null)
  const save = () => {
    store.save()
    close()
  }
  const finish = (
    children: ReactNode,
    label: string,
    submit: (data: Record<string, string>) => void,
  ) => (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
      }}
    >
      <div className="modal-body">{children}</div>
      <footer className="modal-footer">
        <Button variant="ghost" type="button" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">{label}</Button>
      </footer>
    </form>
  )
  function content() {
    switch (modal) {
      case 'mode':
        return (
          <div className="modal-body menu-list">
            {Object.entries(modes).map(([mode, [, description]]) => (
              <button
                className="option"
                key={mode}
                onClick={() => {
                  if (store.viewOnly()) return
                  s.mode = mode
                  save()
                }}
              >
                <span>
                  {mode}
                  <small>{description}</small>
                </span>
                {mode === s.mode && <Check size={17} />}
              </button>
            ))}
          </div>
        )
      case 'search': {
        const found = store.history.filter((a) =>
          [a.title, a.context.brief, ...current(a.messages).map((m) => m.text)].some((t) =>
            t.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        )
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (found[0]) store.use(found[0])
            }}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
              e.preventDefault()
              const stops = [
                ...e.currentTarget.querySelectorAll<HTMLElement>('input, .palette-list button'),
              ]
              const at = stops.indexOf(document.activeElement as HTMLElement)
              // The first result is already marked while typing, so Down moves to the second.
              const next = e.key === 'ArrowUp' ? at - 1 : at === 0 ? 2 : at + 1
              stops[Math.min(stops.length - 1, Math.max(0, next))]?.focus()
            }}
          >
            <label className="palette-field">
              <Search size={18} />
              <input
                ref={searchInput}
                type="search"
                placeholder="Search sessions"
                aria-label="Search sessions"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="palette-list">
              {found.map((a, i) => (
                <button
                  type="button"
                  key={a.id}
                  className={i ? '' : 'first'}
                  onClick={() => store.use(a)}
                >
                  <span className="truncate">{a.title}</span>
                  <small>
                    {new Date(a.updated).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                  </small>
                </button>
              ))}
              {!found.length && (
                <p role="status">{query ? 'No matching sessions' : 'No sessions yet'}</p>
              )}
            </div>
          </form>
        )
      }
      case 'importInfo':
        return (
          <div className="modal-body">
            <p>
              {m?.author} · {s.imports?.[m?.importId || '']?.label || 'Imported reply'}
            </p>
            {m?.by && <p>Imported by {m.by}</p>}
          </div>
        )
      case 'history':
        return (
          <div className="modal-body versions">
            {s.versions.toReversed().map((v) => (
              <details key={v.number}>
                <summary>
                  <ChevronRight size={15} />v{v.number} · {v.tag}
                  {v.tag.startsWith('Synthesis') && <AIBadge />}
                  <small>{new Date(v.time).toLocaleDateString()}</small>
                </summary>
                <div className="prose">
                  {savedCover(s, v) && (
                    <img
                      loading="lazy"
                      className="cover"
                      src={coverSource(s, savedCover(s, v))}
                      alt="Cover"
                    />
                  )}
                  <Markdown text={v.text} session={s} />
                </div>
                {accessOf(s) === 'owner' && (
                  <div className="version-actions">
                    {v !== latest && (
                      <Button variant="outline" disabled={busy} onClick={() => store.restore(v)}>
                        Restore v{v.number}
                      </Button>
                    )}
                    <Button variant="ghost" disabled={busy} onClick={() => setRemoving(v)}>
                      <Trash2 size={16} /> Delete v{v.number}
                    </Button>
                  </div>
                )}
              </details>
            ))}
            {removing && (
              <Dialog
                title={'Delete v' + removing.number + '?'}
                description={
                  s.versions.length === 1
                    ? 'This is the only version, so the synthesis goes, and its public page if it has one. This can’t be undone.'
                    : removing === latest
                      ? 'v' +
                        s.versions.at(-2)!.number +
                        ' becomes the current version. This can’t be undone.'
                      : 'This can’t be undone.'
                }
                role="alertdialog"
                initialFocus={cancel}
                close={() => setRemoving(undefined)}
              >
                <DeleteActions
                  action="Delete"
                  busy={busy}
                  cancelRef={cancel}
                  cancel={() => setRemoving(undefined)}
                  confirm={() => {
                    setRemoving(undefined)
                    void store.deleteVersion(removing)
                  }}
                />
              </Dialog>
            )}
          </div>
        )
      case 'confirm':
        return (
          c &&
          finish(
            <>
              {!!c.attachments?.length && (
                <p className="cost-files">
                  {c.attachments.join(' · ')}
                  {c.shortened && (
                    <>
                      <br />
                      Long files shortened to fit.
                    </>
                  )}
                  {c.hasPhotos && (
                    <>
                      <br />
                      Image charges may apply.
                    </>
                  )}
                </p>
              )}
              {c.rows.map((row) => (
                <div className="cost" key={row.handle}>
                  <b>
                    @{row.handle} · {row.account}
                  </b>
                  <p>
                    {row.size.toLocaleString()} characters · {row.price}
                  </p>
                </div>
              ))}
              <p>
                OpenRouter and the model’s provider get your message, the recent chat, shared context and
                files. Tandem asks this once for each account.
              </p>
            </>,
            c.kind === 'reply' ? 'Send message' : 'Write draft',
            c.action,
          )
        )
      case 'help': {
        const key = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
        return (
          <div className="modal-body">
            <div className="panel-tabs" role="group" aria-label="Help">
              {['Shortcuts', 'Quick guide'].map((t) => (
                <button key={t} aria-pressed={help === t} onClick={() => setHelp(t)}>
                  {t}
                </button>
              ))}
            </div>
            {help === 'Shortcuts'
              ? shortcutGroups(key, matchMedia('(display-mode: standalone)').matches).map(
                  ([title, rows]) => (
                    <section className="key-group" key={title}>
                      <h3>{title}</h3>
                      {rows.map(([label, ...keys]) => (
                        <div className="keybinding" key={label}>
                          {label}
                          <span>
                            {keys.map((k) => (
                              <kbd key={k}>{k}</kbd>
                            ))}
                          </span>
                        </div>
                      ))}
                    </section>
                  ),
                )
              : guide.map(([icon, title, detail, example]) => {
                  const Icon = guideIcons[icon as keyof typeof guideIcons]
                  return (
                    <div className="guide-entry" key={title}>
                      <Icon />
                      <span className="panel-text">
                        <strong>{title}</strong>
                        <span>{detail}</span>
                        {example && <code>{example}</code>}
                      </span>
                    </div>
                  )
                })}
          </div>
        )
      }
    }
  }
  return (
    <Dialog
      wide={modal === 'history'}
      palette={modal === 'search'}
      title={titles[modal]}
      initialFocus={modal === 'search' ? searchInput : undefined}
      close={close}
    >
      {content()}
    </Dialog>
  )
}
