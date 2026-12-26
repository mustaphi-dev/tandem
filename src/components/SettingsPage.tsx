import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown, ChevronLeft, Menu } from 'lucide-react'
import { modes } from '../workspace.js'
import { connected, developer, request } from '../openrouter.ts'
import { currentUser, signOut } from '../account.ts'
import { isReady } from '../library.js'
import { member } from '../models.ts'
import { defaultFormats, textSizes, themes } from '../session.ts'
import type { Store } from '../store.ts'
import { builtin } from '../../core/types.ts'
import { Avatar } from './Avatar'
import { Button, IconButton } from './ui/button'
import './settings.css'

function Row({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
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

type UsageDay = { day: string; tokens: number }
function formatTokens(value: number) {
  const n = Number(value)
  if (n >= 1000) return Math.round(n / 1000) + 'k'
  return String(n)
}
function formatDay(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
function UsageChart({ days }: { days: UsageDay[] }) {
  const data = days.map((day) => ({ label: formatDay(day.day), tokens: day.tokens }))
  return (
    <figure className="usage-chart">
      <figcaption>Last 30 days</figcaption>
      <div className="usage-plot">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--chart-line)" />
            <XAxis
              dataKey="label"
              interval={4}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={44}
              tickFormatter={formatTokens}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--hover)' }}
              contentStyle={{
                background: 'var(--raised)',
                border: 0,
                borderRadius: 8,
                boxShadow: 'var(--shadow-menu)',
                color: 'var(--ink)',
              }}
              formatter={(value) => [Number(value).toLocaleString() + ' tokens', 'Included models']}
            />
            <Bar dataKey="tokens" fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
export function SettingsPage({ store }: { store: Store }) {
  const { db, preferences } = store
  const count = db.accounts.filter((a) => connected(a.id) && a.id !== builtin.id).length
  const leads = db.library.team.filter((agent) => isReady(agent, db.library))
  const [allowance, setAllowance] = useState<{ used: number; limit: number; days: UsageDay[] }>()
  const [email, setEmail] = useState('')
  useEffect(() => {
    void currentUser().then(
      (user) => setEmail(user?.email || ''),
      () => {},
    )
    void request('usage')
      .then((response) => response.json())
      .then(setAllowance, () => {})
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
          <Row
            label="First to respond"
            hint="Speaks first. Later models follow in order."
          >
            <span className="select">
              <select
                aria-label="First to respond"
                value={leads.some((agent) => agent.handle === db.defaults.lead) ? db.defaults.lead : ''}
                onChange={(e) => {
                  const lead = e.target.value
                  const session = store.session
                  if (lead && member(session, lead)) {
                    session.lead = lead
                    store.writer.modelsChanged(session)
                    store.save(session)
                  }
                  void preferences({ defaults: { ...db.defaults, lead } })
                }}
              >
                <option value="">First selected model</option>
                {leads.map((agent) => (
                  <option key={agent.handle} value={agent.handle}>
                    {agent.handle}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </span>
          </Row>
          <Row
            label="Collaboration mode"
            hint="Used when a message does not start with /."
          >
            {select('mode', 'Collaboration mode', Object.keys(modes))}
          </Row>
          <Row label="Synthesis format">
            {select('format', 'Synthesis format', defaultFormats)}
          </Row>
        </section>
        <section>
          <h2>Included models</h2>
          <div className="usage-today">
            <div>
              <span>Used today</span>
              <span>
                {allowance
                  ? allowance.used.toLocaleString() + ' of ' + allowance.limit.toLocaleString() + ' tokens'
                  : 'Loading…'}
              </span>
            </div>
            <progress
              aria-label="Daily allowance used"
              max={allowance?.limit || 1}
              value={allowance?.used || 0}
            />
            <p className="usage-note">One daily total covers all included models.</p>
          </div>
          {allowance && <UsageChart days={allowance.days} />}
        </section>
        <section>
          <h2>Account &amp; data</h2>
          {developer() && (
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
          )}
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
        </section>
      </div>
    </section>
  )
}
