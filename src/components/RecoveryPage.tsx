import { useEffect, useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, RotateCw } from 'lucide-react'
import { signOut } from '../account.ts'
import { Mark } from '../landing/Mark'
import { Onlookers, Thread } from './Onlookers'
import './auth.css'

type Props = { signedIn: boolean; expired: boolean; retry: () => Promise<boolean> }

export function RecoveryPage({ signedIn, expired, retry }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [pending, setPending] = useState<'retry' | 'leave' | null>(null)
  const [notice, setNotice] = useState('')
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [name, you, they, detail] = offline
    ? [
        'Offline',
        'You’re offline.',
        'They’ll wait.',
        'Check your internet connection and try again.',
      ]
    : expired
      ? [
          'Session expired',
          'You were signed out.',
          'They kept your place.',
          'Your session expired. Sign in again to open your workspace.',
        ]
      : [
          'Can’t connect',
          signedIn ? 'You’re signed in.' : 'You’re here.',
          'They can’t hear you.',
          signedIn
            ? 'Your workspace didn’t load. Try again in a moment.'
            : 'Tandem didn’t respond. Try again in a moment.',
        ]
  const login = expired && !offline

  useEffect(() => {
    document.title = name + ' · Tandem'
    heading.current?.focus({ preventScroll: true })
  }, [name])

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
    <section className="auth-page tandem" aria-labelledby="recovery-title">
      <header className="auth-nav">
        <div>
          <Mark />
          Tandem
        </div>
        {signedIn && !login && (
          <button className="auth-link" disabled={!!pending} onClick={() => void run('leave')}>
            {pending === 'leave' ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </header>
      <div className="auth-layout">
        <div className="auth-words">
          <h1 id="recovery-title" className="title" tabIndex={-1} ref={heading}>
            {you} <span>{they}</span>
          </h1>
          <Thread sent={login ? 0 : 0.5} cut />
        </div>
        <div className="auth-side">
          <Onlookers eyes={offline ? 'shut' : 'open'} />
          <div className="auth-form">
            <p role="status">{login || offline ? detail : notice || detail}</p>
            <button
              className="button auth-submit"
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
        </div>
      </div>
    </section>
  )
}
