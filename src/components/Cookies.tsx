import { useSyncExternalStore } from 'react'
import { choice, choose, onChoice } from '../remember.ts'
import './cookies.css'

/** Asks once. Nothing optional is stored until the person accepts. */
export function Cookies() {
  const chosen = useSyncExternalStore(onChoice, choice, () => 'no')
  if (chosen) return null
  return (
    <section className="tandem cookies" aria-labelledby="cookies-title">
      <h2 id="cookies-title">Can Tandem remember your choices?</h2>
      <p>
        Things like your theme and panel sizes, kept in this browser. On a computer, also about 40 MB of files
        so voice typing starts at once. No ads and no tracking. Signing in always uses a cookie.{' '}
        <a href="/privacy.html#storage">Details</a>
      </p>
      <div>
        <button type="button" onClick={() => choose(false)}>
          Reject
        </button>
        <button type="button" onClick={() => choose(true)}>
          Accept
        </button>
      </div>
    </section>
  )
}
