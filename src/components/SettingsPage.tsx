import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  Clock3,
  Download,
  FileText,
  Gauge,
  LogOut,
  Menu,
  Pencil,
  Plug,
  Type,
  Workflow,
} from 'lucide-react'
import { modes } from '../workspace.js'
import { connected, developer, request } from '../openrouter.ts'
import { currentUser, signOut } from '../account.ts'
import { defaultFormats, textSizes } from '../session.ts'
import type { Store } from '../store.ts'
import { builtin } from '../../core/types.ts'
import { Avatar } from './Avatar'
import { Button, IconButton } from './ui/button'
import './settings.css'

function Row({
  icon,
  label,
  hint,
  children,
}: {
  icon: ReactNode
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="preference">
      <span className="pref-label">
        {icon}
        <span>
          {label}
          {hint && <small>{hint}</small>}
        </span>
      </span>
      {children}
    </div>
  )
}

function Toggle({
  label,
  checked,
  change,
}: {
  label: string
  checked: boolean
  change: (next: boolean) => void
}) {
  return (
    <button
      className="pref-switch"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => change(!checked)}
    />
  )
}

function Profile({ store }: { store: Store }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(store.db.name)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setEditing(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  if (editing)
    return (
      <form
        className="profile-edit"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void store.preferences({ name: name.trim() })
          close()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
      >
        <input
          autoFocus
          aria-label="Display name"
          maxLength={80}
          value={name}
          required
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="button" variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          Save
        </Button>
      </form>
    )
  return (
    <div className="settings-profile">
      <Avatar family="You" name={store.db.name} />
      <div>
        <span>Display name</span>
        <strong>{store.db.name}</strong>
      </div>
      <button
        className="basic"
        ref={trigger}
        aria-label="Edit display name"
        onClick={() => {
          setName(store.db.name)
          setEditing(true)
        }}
      >
        <Pencil size={15} />
        Edit
      </button>
    </div>
  )
}

export function SettingsPage({ store }: { store: Store }) {
  const { db, preferences } = store
  const count = db.accounts.filter((a) => connected(a.id) && a.id !== builtin.id).length
  const [allowance, setAllowance] = useState('')
  const [email, setEmail] = useState('')
  useEffect(() => {
    void currentUser().then(
      (user) => setEmail(user?.email || ''),
      () => {},
    )
    void request('usage')
      .then((response) => response.json())
      .then(
        ({ used, limit }: { used: number; limit: number }) =>
          setAllowance(used.toLocaleString() + ' of ' + limit.toLocaleString() + ' tokens'),
        () => {},
      )
  }, [])
  function select(key: 'mode' | 'format', label: string, options: string[]) {
    return (
      <span className="select">
        <select
          aria-label={label}
          value={db.defaults[key]}
          onChange={(e) => void preferences({ defaults: { ...db.defaults, [key]: e.target.value } })}
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown size={16} />
      </span>
    )
  }
  return (
    <section id="settings" aria-label="Settings">
      <header className="hub-nav">
        <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
          <Menu size={19} />
        </IconButton>
        <Button
          variant="ghost"
          className="back-session"
          aria-label="Back to session"
          onClick={store.back}
        >
          <ChevronLeft size={17} />
          <span className="truncate">{store.session.title}</span>
        </Button>
      </header>
      <div className="hub-view">
        <div className="hub-heading">
          <h1>Settings</h1>
        </div>
        <Profile store={store} />
        <section>
          <h2>Chat</h2>
          <Row icon={<Type />} label="Text size">
            <div className="text-sizes" role="group" aria-label="Chat text size">
              {textSizes.map((size) => (
                <button
                  key={size}
                  aria-pressed={db.textSize === size}
                  onClick={() => void preferences({ textSize: size })}
                >
                  {size}
                </button>
              ))}
            </div>
          </Row>
          <Row icon={<Clock3 />} label="Show timestamps">
            <Toggle
              label="Show timestamps"
              checked={db.timestamps}
              change={(timestamps) => void preferences({ timestamps })}
            />
          </Row>
        </section>
        <section>
          <h2>New sessions</h2>
          <Row icon={<Workflow />} label="Collaboration mode" hint="Used when a message does not start with /.">
            {select('mode', 'Collaboration mode', Object.keys(modes))}
          </Row>
          <Row icon={<FileText />} label="Synthesis format">
            {select('format', 'Synthesis format', defaultFormats)}
          </Row>
        </section>
        <section>
          <h2>Account &amp; data</h2>
          <Row icon={<Gauge />} label="Included models today">
            <div className="account-action">
              <span>{allowance}</span>
            </div>
          </Row>
          {developer() && (
            <Row icon={<Plug />} label="Model accounts">
              <div className="account-action">
                {!!count && <span>{count} connected</span>}
                <Button
                  variant="outline"
                  aria-label={count ? 'Manage accounts' : 'Connect account'}
                  onClick={() => store.navigate('accounts')}
                >
                  {count ? 'Manage' : 'Connect'}
                </Button>
              </div>
            </Row>
          )}
          <Row icon={<Download />} label="Download workspace">
            <Button variant="outline" aria-label="Download workspace" onClick={store.backup}>
              Export JSON
            </Button>
          </Row>
          <button
            className="sign-out"
            onClick={async () => {
              await store.writer.flush()
              if (store.error) return
              await signOut()
              location.replace('/')
            }}
          >
            <LogOut size={18} /> Sign out{email && <span className="signed-in-as">{email}</span>}
          </button>
        </section>
      </div>
    </section>
  )
}
