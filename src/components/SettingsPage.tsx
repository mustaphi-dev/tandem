import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown, ChevronLeft, Menu } from 'lucide-react'
import { modes } from '../workspace.js'
import { connected } from '../openrouter.ts'
import { currentUser, signOut } from '../account.ts'
import { isReady } from '../library.js'
import { member } from '../models.ts'
import { textSizes, themes } from '../session.ts'
import type { Store } from '../store.ts'
import { builtin } from '../../core/types.ts'
import { Avatar } from './Avatar'
import { UsageBar, useUsage, type AccountDay, type Part, type UsageDay } from './Usage'
import { Button, IconButton } from './ui/button'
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

function formatTokens(value: number) {
  const n = Number(value)
  if (n >= 1000) return Math.round(n / 1000) + 'k'
  return String(n)
}
function formatDay(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
const colours = ['var(--accent)', 'var(--live)', 'var(--warn-text)']
function UsageChart({
  days,
  accounts,
  parts,
}: {
  days: UsageDay[]
  accounts: AccountDay[]
  parts: Part[]
}) {
  // One colour per account, as in the bar above. Accounts since disconnected share one more.
  const series = parts.map((part, i) => ({
    name: part.name,
    colour: colours[Math.min(i, 2)],
    on: (day: UsageDay) =>
      i ? (accounts.find((a) => a.account === part.id && a.day === day.day)?.tokens ?? 0) : day.tokens,
  }))
  const gone = accounts.filter((a) => !parts.some((part) => part.id === a.account))
  if (gone.length)
    series.push({
      name: 'Disconnected accounts',
      colour: 'var(--muted)',
      on: (day) => gone.reduce((sum, a) => sum + (a.day === day.day ? a.tokens : 0), 0),
    })
  const data = days.map((day) => ({
    label: formatDay(day.day),
    ...Object.fromEntries(series.map((item, i) => ['s' + i, item.on(day)])),
  }))
  return (
    <figure className="usage-chart">
      <figcaption>Tokens, last 30 days</figcaption>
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
              formatter={(value, name) => [Number(value).toLocaleString(), name]}
            />
            {series.map((item, i) => (
              <Bar
                key={item.name + i}
                stackId="day"
                dataKey={'s' + i}
                name={item.name}
                fill={item.colour}
                stroke="var(--paper)"
                strokeWidth={series.length > 1 ? 1 : 0}
                maxBarSize={14}
              />
            ))}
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
  const usage = useUsage(store)
  const [email, setEmail] = useState('')
  useEffect(() => {
    void currentUser().then(
      (user) => setEmail(user?.email || ''),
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
          <Row label="First to respond" hint="Speaks first. Later models follow in order.">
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
              <UsageChart {...usage} />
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
        </section>
      </div>
    </section>
  )
}
