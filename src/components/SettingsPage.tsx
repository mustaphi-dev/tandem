import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, Menu } from 'lucide-react'
import { modes } from '../workspace.js'
import { connected } from '../openrouter.ts'
import { currentUser, signOut } from '../account.ts'
import { textSizes, themes } from '../session.ts'
import type { Store } from '../store.ts'
import { builtin } from '../../core/types.ts'
import { Avatar } from './Avatar'
import { UsageBar, useUsage } from './Usage'
import { Button, IconButton } from './ui/button'
import { DeleteAccount } from './DeleteAccount'
import './settings.css'

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="preference">
      <span className="pref-label">
        {label}
        {hint && <small>{hint}</small>}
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

function Profile({ store, email }: { store: Store; email: string }) {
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
        className="settings-profile"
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
        <Avatar family="You" name={store.db.name} />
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
        <strong>{store.db.name}</strong>
        {email && <span>{email}</span>}
      </div>
      <button
        className="bordered"
        ref={trigger}
        aria-label="Edit display name"
        onClick={() => {
          setName(store.db.name)
          setEditing(true)
        }}
      >
        Edit
      </button>
    </div>
  )
}

// The chart library is large, and only this page draws a chart. The numbers above
// it still show if it cannot be downloaded.
const UsageChart = lazy<typeof import('./UsageChart').default>(() =>
  import('./UsageChart').catch(() => ({ default: () => null })),
)
let lastEmail = ''
export function SettingsPage({ store }: { store: Store }) {
  const { db, preferences } = store
  const count = db.accounts.filter((a) => connected(a.id) && a.id !== builtin.id).length
  const usage = useUsage(store)
  const [email, setEmail] = useState(lastEmail)
  useEffect(() => {
    void currentUser().then(
      (user) => setEmail((lastEmail = user?.email || '')),
      () => {},
    )
  }, [])
  return (
    <section id="settings" aria-label="Settings">
      <header className="hub-nav">
        <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
          <Menu />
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
        <Profile store={store} email={email} />
        <Row label="Files">
          <button className="bordered" onClick={() => store.navigate('files')}>
            View all
          </button>
        </Row>
        <section>
          <h2>Reading</h2>
          <Row label="Appearance">
            <div className="text-sizes" role="group" aria-label="Appearance">
              {themes.map((theme) => (
                <button
                  key={theme}
                  aria-pressed={db.theme === theme}
                  onClick={() => void preferences({ theme })}
                >
                  {theme}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Text size" hint="Conversation and synthesis">
            <div className="text-sizes" role="group" aria-label="Text size">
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
          <Row label="Show timestamps">
            <Toggle
              label="Show timestamps"
              checked={db.timestamps}
              change={(timestamps) => void preferences({ timestamps })}
            />
          </Row>
        </section>
        <section>
          <h2>New sessions</h2>
          <Row label="Collaboration mode" hint="Used when a message does not start with /.">
            <span className="select">
              <select
                aria-label="Collaboration mode"
                value={db.defaults.mode}
                onChange={(e) =>
                  void preferences({ defaults: { ...db.defaults, mode: e.target.value } })
                }
              >
                {Object.keys(modes).map((mode) => (
                  <option key={mode}>{mode}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </span>
          </Row>
        </section>
        <section>
          <h2>Usage</h2>
          {usage && (
            <>
              <UsageBar parts={usage.parts} />
              <ul className="usage-list">
                {usage.parts.map((part) => (
                  <li key={part.id}>
                    <i aria-hidden="true" />
                    <span className="truncate">{part.name}</span>
                    <b>{part.exact}</b>
                    <small>{part.note}</small>
                  </li>
                ))}
              </ul>
              <Suspense fallback={<div className="usage-chart usage-wait" />}>
                <UsageChart {...usage} />
              </Suspense>
            </>
          )}
        </section>
        <section>
          <h2>Account &amp; data</h2>
          <Row label="Model accounts">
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
          <Row label="Download workspace">
            <Button variant="outline" aria-label="Download workspace" onClick={store.backup}>
              Export JSON
            </Button>
          </Row>
          <Row label="This device">
            <Button
              variant="outline"
              onClick={async () => {
                await store.writer.flush()
                if (store.error) return
                try {
                  await signOut()
                  location.replace('/')
                } catch {
                  store.toast('Couldn’t sign out. Try again.')
                }
              }}
            >
              Sign out
            </Button>
          </Row>
          <Row label="Privacy">
            <a className="pref-link" href="/privacy.html" target="_blank" rel="noopener">
              Privacy notice
            </a>
          </Row>
          <Row label="Delete account">
            <DeleteAccount store={store} />
          </Row>
        </section>
      </div>
    </section>
  )
}
