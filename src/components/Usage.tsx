import { useEffect, useState } from 'react'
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

/** Today's included tokens and what is left on each connected account, read again after each run and when the tab is shown again. */
export function Usage({ store }: { store: Store }) {
  const [today, setToday] = useState<{ used: number; limit: number }>()
  const running = !!store.run
  const [left, setLeft] = useState<Record<string, string>>({})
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
          (key) => live && setLeft((old) => ({ ...old, [id]: key.left && key.left + ' left' })),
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
  if (!today) return null
  const { used, limit } = today
  const spent = used >= limit
  const exact = used.toLocaleString() + ' of ' + limit.toLocaleString() + ' included tokens used today'
  return (
    <div className="usages">
      <button
        className={'usage' + (spent ? ' spent' : '')}
        title={exact + '. Resets at ' + resetTime() + '.'}
        onClick={() => store.navigate('settings')}
      >
        <span>
          {spent ? 'Resets at ' + resetTime() : 'Included tokens'}
          <small>
            {short(used)} / {short(limit)}
          </small>
        </span>
        <progress aria-label="Included tokens used today" max={limit} value={Math.min(used, limit)} />
      </button>
      {own.map((a) => (
        <button key={a.id} className="usage" onClick={() => store.navigate('accounts')}>
          <span>
            <span className="truncate">{a.name}</span>
            <small>{left[a.id] ?? ''}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
