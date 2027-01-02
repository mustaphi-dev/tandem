import { useEffect, useId, useState } from 'react'
import { builtin } from '../../core/types.ts'
import { providerOf } from '../../core/providers.ts'
import { connected, keyLimit, request } from '../openrouter.ts'
import type { Store } from '../store.ts'

// Rounded down, so a limit that is nearly used never reads as full.
const short = (n: number) =>
  n >= 1e6 ? Math.floor(n / 1e5) / 10 + 'M' : n >= 1000 ? Math.floor(n / 1000) + 'k' : String(n)

type Limit = Awaited<ReturnType<typeof keyLimit>>

export type UsageDay = { day: string; tokens: number }
export type AccountDay = UsageDay & { account: string }
export type Part = {
  id: string
  name: string
  share: number
  amount: string
  exact: string
  note: string
  page: 'settings' | 'accounts'
}

type Today = { used: number; limit: number; days: UsageDay[]; accounts?: AccountDay[] }
// The last numbers, so Settings shows them at once and refreshes them in place. Signing out reloads the page.
let lastToday: Today | undefined
let lastLimits: Record<string, Limit> = {}

/** What each account has used of its own limit. Read again after each run and when the tab is shown again. */
export function useUsage(store: Store) {
  const [today, setToday] = useState(lastToday)
  const [limits, setLimits] = useState(lastLimits)
  const running = !!store.runs.size
  const own = store.db.accounts.filter((a) => a.id !== builtin.id && connected(a.id))
  // Only OpenRouter says what a key has spent.
  const ids = own.filter((a) => !providerOf(a.id)).map((a) => a.id).join(' ')
  useEffect(() => {
    if (running) return
    let live = true
    const load = () => {
      if (document.hidden) return
      void request('usage')
        .then((response) => response.json())
        .then(
          (data) => live && setToday((lastToday = data)),
          () => {},
        )
      for (const id of ids.split(' ').filter(Boolean))
        keyLimit(id).then(
          (key) => live && setLimits((lastLimits = { ...lastLimits, [id]: key })),
          () => {},
        )
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', load)
    }
  }, [running, ids])
  if (!today) return
  const { used, limit, days, accounts = [] } = today
  const parts: Part[] = [
    {
      id: builtin.id,
      name: 'Included tokens',
      share: limit ? Math.min(1, used / limit) : 1,
      amount: short(used) + ' of ' + short(limit),
      exact: used.toLocaleString() + ' of ' + limit.toLocaleString(),
      note:
        used < limit
          ? short(limit - used) + ' left'
          : own.length
            ? 'All used'
            : 'Connect an account to continue',
      page: used < limit ? 'settings' : 'accounts',
    },
    ...own.map((a) => {
      const key = limits[a.id]
      const provider = providerOf(a.id)
      const amount = !key ? '' : key.limit ? key.spent + ' of ' + key.limit : key.spent
      return {
        id: a.id,
        name: a.name,
        share: key?.share ?? 0,
        amount,
        exact: amount,
        note: provider ? 'Billed by ' + provider.name : !key ? 'Usage unavailable' : key.limit ? key.left + ' left' : 'No spending limit',
        page: 'accounts' as const,
      }
    }),
  ]
  return { parts, days, accounts, spent: used >= limit }
}

/** One bar with a part for each account, because tokens and dollars cannot be added up. */
export function UsageBar({ parts }: { parts: Part[] }) {
  return (
    <span className="usage-parts" aria-hidden="true">
      {parts.map((part) => (
        <i key={part.id}>
          <i style={{ width: part.share * 100 + '%' }} />
        </i>
      ))}
    </span>
  )
}

/** The bar in the sidebar. Its numbers show on hover, focus or tap. */
export function Usage({ store }: { store: Store }) {
  const usage = useUsage(store)
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!usage) return null
  const { parts, spent } = usage
  return (
    <div
      className="usage"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()
        setOpen(false)
      }}
    >
      <button
        className={'usage-bar' + (spent ? ' spent' : '')}
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          // Safari does not focus a button on click, and closing on a tap elsewhere needs focus.
          e.currentTarget.focus()
          setOpen(true)
        }}
      >
        <span>
          {spent ? 'Included tokens used up' : 'Usage'}
          {parts.length === 1 && !spent && <small>{parts[0].amount}</small>}
        </span>
        <UsageBar parts={parts} />
      </button>
      <div id={id} className="usage-pop" hidden={!open}>
        <div>
          {parts.map((part) => (
            <button key={part.id} onClick={() => store.navigate(part.page)}>
              <i aria-hidden="true" />
              <span className="truncate">{part.name}</span>
              <b>{part.amount}</b>
              <small>{part.note}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
