import { useEffect, useRef, useState } from 'react'
import { Globe, Link2, Users } from 'lucide-react'
import { request } from '../openrouter.ts'
import { accessOf } from '../session.ts'
import type { Store } from '../store.ts'
import { Button } from './ui/button'
import './session-menu.css'

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((part) => part[0] || '')
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  )
}

type Published = { token: string | null; created?: number }
type PublicLinkProps = { store: Store; page: Published | null; setPage: (page: Published) => void }
const publicPath = (id: string) => 'sessions/' + encodeURIComponent(id) + '/public'
/** Makes a read-only copy of the session that anyone with the link can open. */
function PublicLink({ store, page, setPage }: PublicLinkProps) {
  const s = store.session
  const path = publicPath(s.id)
  const [busy, setBusy] = useState(false)
  async function run(task: () => Promise<void>) {
    setBusy(true)
    try {
      await task()
    } catch (e) {
      store.toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function copy(token: string) {
    const link = location.origin + '/#read=' + token
    try {
      await navigator.clipboard.writeText(link)
      store.toast('Public link copied.')
    } catch {
      store.toast('Link: ' + link)
    }
  }
  const publish = (first: boolean) =>
    run(async () => {
      await store.writer.flush()
      const next = await (await request(path, { name: store.db.name })).json()
      setPage(next)
      if (first) await copy(next.token)
      else store.toast('Public page updated.')
    })
  if (!page || !s.messages.length) return null
  return (
    <section className="public-link">
      <h2>Public link</h2>
      {page.token ? (
        <>
          <p>
            Anyone can read the chat as it was on{' '}
            {new Date(page.created!).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            .
          </p>
          <div>
            <Button variant="outline" disabled={busy} onClick={() => void copy(page.token!)}>
              <Link2 size={16} /> Copy
            </Button>
            <Button variant="outline" disabled={busy || !!store.run} onClick={() => void publish(false)}>
              Update
            </Button>
            <button
              className="stop-sharing"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await request(path, undefined, undefined, 'DELETE')
                  setPage({ token: null })
                  store.toast('The public link no longer works.')
                })
              }
            >
              Turn off
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Anyone can read this chat and its saved synthesis without an account, with first names only.
            Pictures that models made are included. Shared context, files you attach and later messages stay
            private.
          </p>
          <Button variant="outline" disabled={busy || !!store.run} onClick={() => void publish(true)}>
            <Globe size={16} /> Create public link
          </Button>
        </>
      )}
    </section>
  )
}

export function ShareMenu({ store }: { store: Store }) {
  const s = store.session
  const access = accessOf(s)
  const [open, setOpen] = useState(false)
  const [linkRole, setLinkRole] = useState<'view' | 'edit'>('view')
  const [page, setPage] = useState<Published | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  // The button says whether the session is public, so this is read before the panel opens.
  const saved = access === 'owner' && s.messages.length > 0
  useEffect(() => {
    setPage(null)
    if (!saved) return
    let live = true
    void request(publicPath(s.id))
      .then((response) => response.json())
      .then((next) => live && setPage(next))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [s.id, saved])
  useEffect(() => {
    if (!open) return
    void store.poll()
    if (access !== 'owner') return
    void request('sessions/' + encodeURIComponent(s.id) + '/invite')
      .then((response) => response.json())
      .then((data: { role?: string }) => {
        if (data.role === 'view' || data.role === 'edit') setLinkRole(data.role)
      })
      .catch(() => {})
    function dismiss(event: PointerEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])
  const people = s.members || []
  const label = s.guest
    ? access === 'edit'
      ? 'Editing'
      : 'Viewing'
    : people.length
      ? people
          .slice(0, 3)
          .map((person) => person.name)
          .join(', ')
      : page?.token
        ? 'Public'
        : s.shared
          ? 'Shared'
          : 'Share'
  // Sharing goes on until it is turned off, so the button keeps a mark for as long as it does.
  const on =
    !s.guest && [s.shared && 'invite link', page?.token && 'public link'].filter(Boolean).join(' and ')
  const ShareIcon = page?.token ? Globe : Users
  return (
    <div className="share" ref={panel}>
      <button
        type="button"
        className={people.length ? 'context' : 'iconbtn muted'}
        aria-expanded={open}
        aria-label={[label === 'Share' ? label : 'Sharing, ' + label, on && on + ' on']
          .filter(Boolean)
          .join(', ')}
        title={on ? on[0].toUpperCase() + on.slice(1) + ' on' : label}
        onClick={() => setOpen((value) => !value)}
      >
        {people.length ? (
          <span className="share-faces">
            {people.slice(0, 3).map((person) => (
              <span className="share-face" key={person.id} title={person.name}>
                {initials(person.name)}
              </span>
            ))}
            {people.length > 3 && <span className="share-face more">+{people.length - 3}</span>}
          </span>
        ) : (
          <ShareIcon />
        )}
        {on && <i className="share-on" aria-hidden="true" />}
      </button>
      {open && (
        <div className="share-panel" role="dialog" aria-label="Sharing">
          {access === 'owner' ? (
            <>
              <h2>Share session</h2>
              <p>People with the link sign in to join.</p>
              <div className="share-roles" role="group" aria-label="Link access">
                {(['view', 'edit'] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={linkRole === role}
                    onClick={() => {
                      setLinkRole(role)
                      if (s.shared) void store.share(s, role)
                    }}
                  >
                    {role === 'view' ? 'Can view' : 'Can edit'}
                  </button>
                ))}
              </div>
              <Button onClick={() => void store.share(s, linkRole, true)}>
                <Link2 size={16} /> Copy link
              </Button>
              {!!s.members?.length && (
                <ul>
                  {s.members.map((person) => (
                    <li key={person.id}>
                      <span className="truncate">{person.name}</span>
                      <select
                        aria-label={'Access for ' + person.name}
                        value={person.role}
                        onChange={(event) =>
                          void store.setAccess(
                            s,
                            person.id,
                            event.target.value === 'view' ? 'view' : 'edit',
                          )
                        }
                      >
                        <option value="view">Can view</option>
                        <option value="edit">Can edit</option>
                      </select>
                      <button onClick={() => void store.removeAccess(s, person.id)}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              {s.shared && (
                <button
                  className="stop-sharing"
                  onClick={() => void store.stopSharing(s).then(() => setOpen(false))}
                >
                  Stop sharing
                </button>
              )}
              <PublicLink key={s.id} store={store} page={page} setPage={setPage} />
            </>
          ) : (
            <p>{access === 'edit' ? 'You can edit.' : 'You can view.'}</p>
          )}
        </div>
      )}
    </div>
  )
}
