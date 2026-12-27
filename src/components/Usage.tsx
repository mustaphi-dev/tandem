import { useEffect, useId, useState } from 'react'
import { builtin } from '../../core/types.ts'
import { connected, keyLimit, request } from '../openrouter.ts'
import type { Store } from '../store.ts'

const short = (n: number) => (n >= 1000 ? Math.round(n / 1000) + 'k' : String(n))

// The allowance follows the UTC day, so the reset is shown in the person's own time.
function resetTime() {
  const midnight = new Date()
  midnight.setUTCHours(24, 0, 0, 0)
  return midnight.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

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

/** What each account has used of its own limit. Read again after each run and when the tab is shown again. */
export function useUsage(store: Store) {
  const [today, setToday] = useState<{
    used: number
    limit: number
    days: UsageDay[]
    accounts?: AccountDay[]
  }>()
  const [limits, setLimits] = useState<Record<string, Limit>>({})
  const running = !!store.run
  const own = store.db.accounts.filter((a) => a.id !== builtin.id && connected(a.id))
  const ids = own.map((a) => a.id).join(' ')
  useEffect(() => {
    if (running) return
    let live = true
    const load = () => {
      if (document.hidden) return
      void request('usage')
        .then((response) => response.json())
        .then(
          (data) => live && setToday(data),
          () => {},
        )
      for (const id of ids.split(' ').filter(Boolean))
        keyLimit(id).then(
          (key) => live && setLimits((old) => ({ ...old, [id]: key })),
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
      share: Math.min(1, used / limit),
      amount: short(used) + ' of ' + short(limit),
      exact: used.toLocaleString() + ' of ' + limit.toLocaleString(),
      note: 'Resets at ' + resetTime(),
      page: 'settings',
    },
    ...own.map((a) => {
      const key = limits[a.id]
      const amount = !key ? '' : key.limit ? key.spent + ' of ' + key.limit : key.spent
      return {
        id: a.id,
        name: a.name,
        share: key?.share ?? 0,
        amount,
        exact: amount,
        note: !key ? 'Usage unavailable' : key.limit ? key.left + ' left' : 'No spending limit',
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
          {spent ? 'Tokens reset at ' + resetTime() : 'Usage'}
          {parts.length === 1 && <small>{parts[0].amount}</small>}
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
