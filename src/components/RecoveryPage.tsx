import { useEffect, useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, RotateCw } from 'lucide-react'
import { signOut } from '../account.ts'
import { Greeting } from '../space/Workshop'
import { BrandMark } from './BrandMark'
import './auth.css'

type Props = { signedIn: boolean; expired: boolean; retry: () => Promise<boolean> }

export function RecoveryPage({ signedIn, expired, retry }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [pending, setPending] = useState<'retry' | 'leave' | null>(null)
  const [notice, setNotice] = useState('')
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [title, emphasis, detail] = offline
    ? ['You’re', 'offline.', 'Check your internet connection and try again.']
    : expired
      ? ['Session', 'expired.', 'Sign in again to open your workspace.']
      : [
          'Can’t',
          'connect.',
          signedIn
            ? 'You’re signed in, but your workspace didn’t load.'
            : 'Tandem didn’t respond. Try again in a moment.',
        ]
  const login = expired && !offline

  useEffect(() => {
    document.title = title + ' ' + emphasis.slice(0, -1) + ' · Tandem'
    heading.current?.focus({ preventScroll: true })
  }, [title, emphasis])

  useEffect(() => {
    function update() {
      setOffline(!navigator.onLine)
      setNotice(navigator.onLine ? 'You’re back online. Try again to reconnect.' : '')
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  async function run(action: 'retry' | 'leave') {
    if (pending) return
    setPending(action)
    setSignOutFailed(false)
    setNotice('')
    try {
      if (action === 'leave') {
        await signOut()
        location.replace(login ? '/#workspace' : '/')
        return
      }
      if (!(await retry())) setNotice('Still unable to connect. Please try again shortly.')
    } catch {
      if (action === 'leave') setSignOutFailed(true)
      else setNotice('Please try again shortly.')
    } finally {
      setPending(null)
    }
  }

  const busy = pending === 'retry' || (login && pending === 'leave')
  return (
    <section className="auth-page recovery" aria-labelledby="recovery-title">
      <header className="auth-nav welcome-nav">
        <div className="wordmark">
          <BrandMark />
          Tandem
        </div>
        {signedIn && !login && (
          <button className="recovery-exit" disabled={!!pending} onClick={() => void run('leave')}>
            {pending === 'leave' ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </header>
      <div className="auth-form recovery-content">
        <Greeting disconnected />
        <div className="auth-heading">
          <h1 id="recovery-title" tabIndex={-1} ref={heading}>
            {title} <em>{emphasis}</em>
          </h1>
          <p role="status">{login || offline ? detail : notice || detail}</p>
        </div>
        <button
          className="auth-submit"
          disabled={!!pending}
          aria-busy={busy}
          onClick={() => void run(login ? 'leave' : 'retry')}
        >
          {busy ? (
            <>
              <LoaderCircle className="auth-spin" size={18} aria-hidden />
              {login ? 'Opening…' : 'Connecting…'}
            </>
          ) : login ? (
            <>
              Sign in <ArrowRight size={18} aria-hidden />
            </>
          ) : (
            <>
              <RotateCw size={17} aria-hidden /> Try again
            </>
          )}
        </button>
        {signOutFailed && (
          <p className="auth-notice" role="alert">
            Couldn’t sign out. Try again.
          </p>
        )}
      </div>
    </section>
  )
}
