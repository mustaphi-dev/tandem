import { useEffect, useState } from 'react'
import { request } from '../openrouter.ts'
import type { Store } from '../store.ts'

const short = (n: number) => (n >= 1000 ? Math.round(n / 1000) + 'k' : String(n))

// The allowance follows the UTC day, so the reset is shown in the person's own time.
function resetTime() {
  const midnight = new Date()
  midnight.setUTCHours(24, 0, 0, 0)
  return midnight.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** Today's included tokens, read again after each run and when the tab is shown again. */
export function Usage({ store }: { store: Store }) {
  const [today, setToday] = useState<{ used: number; limit: number }>()
  const running = !!store.run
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
    }
    load()
    document.addEventListener('visibilitychange', load)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', load)
    }
  }, [running])
  if (!today) return null
  const { used, limit } = today
  const spent = used >= limit
  const exact = used.toLocaleString() + ' of ' + limit.toLocaleString() + ' tokens used today'
  return (
    <button
      className={'usage' + (spent ? ' spent' : '')}
      title={exact + '. Resets at ' + resetTime() + '.'}
      onClick={() => store.navigate('settings')}
    >
      <span>
        {spent ? 'Resets at ' + resetTime() : 'Tokens today'}
        <small>
          {short(used)} / {short(limit)}
        </small>
      </span>
      <progress aria-label="Tokens used today" max={limit} value={Math.min(used, limit)} />
    </button>
  )
}
