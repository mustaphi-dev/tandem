import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ChevronDown,
  ChevronLeft,
  Clock3,
  Download,
  FileText,
  Gauge,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Plug,
  Type,
  Workflow,
} from 'lucide-react'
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
      <figcaption>Last 30 days, all included models</figcaption>
      <div className="usage-plot">
        <ResponsiveContainer width="100%" height={200}>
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
              cursor={{ fill: 'transparent' }}
              contentStyle={{
                background: 'var(--paper)',
                border: '1px solid var(--stroke)',
                borderRadius: 8,
                color: 'var(--ink)',
              }}
              formatter={(value) => [Number(value).toLocaleString() + ' tokens', 'Included models']}
            />
            <Bar dataKey="tokens" fill="#3b82f6" maxBarSize={22} />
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
          <h2>Reading</h2>
          <Row icon={<Moon />} label="Appearance">
            <div className="text-sizes themes" role="group" aria-label="Appearance">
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
          <Row icon={<Type />} label="Text size" hint="Conversation and synthesis">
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
          <p className={'size-sample size-' + db.textSize}>
            The conversation and the synthesis use this size.
          </p>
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
          <Row
            icon={<Workflow />}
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
            icon={<Workflow />}
            label="Collaboration mode"
            hint="Used when a message does not start with /."
          >
            {select('mode', 'Collaboration mode', Object.keys(modes))}
          </Row>
          <Row icon={<FileText />} label="Synthesis format">
            {select('format', 'Synthesis format', defaultFormats)}
          </Row>
        </section>
        <section>
          <h2>Included models</h2>
          <p className="usage-note">
            GPT, DeepSeek, Mistral and the other included models share one daily total. It is not the
            usage of a single model.
          </p>
          <Row icon={<Gauge />} label="Today">
            <div className="account-action">
              <span>
                {allowance
                  ? allowance.used.toLocaleString() +
                    ' of ' +
                    allowance.limit.toLocaleString() +
                    ' tokens'
                  : 'Loading…'}
              </span>
            </div>
          </Row>
          {allowance && <UsageChart days={allowance.days} />}
        </section>
        <section>
          <h2>Account &amp; data</h2>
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
              try {
                await signOut()
                location.replace('/')
              } catch {
                store.toast('Couldn’t sign out. Try again.')
              }
            }}
          >
            <LogOut size={18} /> Sign out{email && <span className="signed-in-as">{email}</span>}
          </button>
        </section>
      </div>
    </section>
  )
}
