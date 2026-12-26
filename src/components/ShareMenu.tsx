import { useEffect, useRef, useState } from 'react'
import { Link2, Users } from 'lucide-react'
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

export function ShareMenu({ store }: { store: Store }) {
  const s = store.session
  const access = accessOf(s)
  const [open, setOpen] = useState(false)
  const [linkRole, setLinkRole] = useState<'view' | 'edit'>('view')
  const panel = useRef<HTMLDivElement>(null)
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
      : 'Share'
  return (
    <div className="share" ref={panel}>
      <button
        className="context"
        aria-expanded={open}
        aria-label={people.length ? 'Sharing, ' + label : 'Sharing'}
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
          <Users size={16} />
        )}
        {!people.length && <span>{label}</span>}
      </button>
      {open && (
        <div className="share-panel" role="dialog" aria-label="Sharing">
          {access === 'owner' ? (
            <>
              <h2>Share session</h2>
              <p>Anyone with the link can join.</p>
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
            </>
          ) : (
            <p>{access === 'edit' ? 'You can edit.' : 'You can view.'}</p>
          )}
        </div>
      )}
    </div>
  )
}
