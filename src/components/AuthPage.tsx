import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { backend, currentUser, describe } from '../account.ts'
import { Mark } from '../landing/Mark'
import { Onlookers, Thread } from './Onlookers'
import './auth.css'

type View = 'signin' | 'signup' | 'forgot' | 'reset' | 'sent'
type Notice = { text: string; field?: string; success?: boolean; expired?: boolean }
const copy = {
  // The first line is you, the second is them.
  signin: ['You’re back.', 'They kept your place.', 'Sign in'],
  signup: ['You start here.', 'They join in.', 'Create account'],
  forgot: ['You forgot it.', 'They never saw it.', 'Send reset link'],
  reset: ['You pick a new one.', 'They won’t look.', 'Save password'],
  sent: ['You check your inbox.', 'They’ll wait here.', 'Back to sign in'],
}

// The password reset email links back here with ?token=.
export function AuthPage({ token, onSignedIn }: { token?: string | null; onSignedIn: () => void }) {
  const [view, setView] = useState<View>(
    token ? 'reset' : location.hash === '#signup' ? 'signup' : 'signin',
  )
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [enteringPassword, setEnteringPassword] = useState(false)
  const [typing, setTyping] = useState(false)
  const [filled, setFilled] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const [you, they, action] = copy[view]
  const invited =
    !!sessionStorage.getItem('tandem.join') && (view === 'signin' || view === 'signup')
  const signingIn = view === 'signin'
  const signingUp = view === 'signup'

  useEffect(() => {
    document.title =
      (view === 'sent' ? 'Check your inbox' : view === 'forgot' ? 'Reset password' : action) +
      ' · Tandem'
    heading.current?.focus({ preventScroll: true })
  }, [view, action])

  function go(next: View) {
    if (
      (next === 'signin' || next === 'signup') &&
      ['#workspace', '#signup'].includes(location.hash)
    ) {
      history.replaceState(null, '', next === 'signup' ? '#signup' : '#workspace')
    }
    setView(next)
    setRevealed(false)
    setEnteringPassword(false)
    setTyping(false)
    setFilled(0)
    setNotice(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (view === 'sent') return go('signin')
    if (notice?.expired) return go('forgot')
    const form = event.currentTarget
    for (const input of form.querySelectorAll('input')) {
      const short = input.name === 'password' && !signingIn && input.value.length < 10
      if (input.checkValidity() && !short && (input.name !== 'name' || input.value.trim())) continue
      const text =
        input.name === 'email'
          ? 'Enter a valid email address.'
          : input.name === 'name'
            ? 'Enter your name.'
            : signingIn
              ? 'Enter your password.'
              : 'Use at least 10 characters for your password.'
      setNotice({ text, field: input.name })
      input.focus()
      return
    }
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    const address = data.email?.trim()
    setBusy(true)
    setNotice(null)
    try {
      const auth = backend().auth
      const result = signingIn
        ? await auth.signIn.email({ email: address, password: data.password })
        : signingUp
          ? await auth.signUp.email({
              email: address,
              password: data.password,
              name: data.name.trim(),
            })
          : view === 'forgot'
            ? await auth.requestPasswordReset({ email: address, redirectTo: location.origin + '/' })
            : await auth.resetPassword({ token: token!, newPassword: data.password })
      if (result.error) {
        setNotice({
          text: describe(result.error),
          expired: view === 'reset' && result.error.code === 'INVALID_TOKEN',
        })
      } else if (view === 'forgot') {
        setEmail(address)
        go('sent')
      } else if (view === 'reset') {
        go('signin')
        setNotice({ text: 'Password saved. Sign in with your new password.', success: true })
      } else if (await currentUser()) {
        onSignedIn()
      } else {
        setNotice({ text: 'Something went wrong. Try again.' })
      }
    } catch {
      setNotice({ text: describe({ status: 0 }) })
    } finally {
      setBusy(false)
    }
  }

  function validation(field: string) {
    return notice?.field === field
      ? { 'aria-invalid': true, 'aria-describedby': 'auth-notice' }
      : {}
  }

  return (
    <section className="auth-page tandem" aria-labelledby="auth-heading">
      <header className="auth-nav">
        <a href="#" aria-label="Tandem home">
          <Mark />
          Tandem
        </a>
      </header>
      <div className="auth-layout">
        <div className="auth-words">
          <h1 id="auth-heading" className="title" tabIndex={-1} ref={heading}>
            {you} <span>{they}</span>
          </h1>
          {invited && (
            <p>{signingIn ? 'Sign in' : 'Create an account'} to join the shared session.</p>
          )}
          {view === 'forgot' && (
            <p>Enter your email and we’ll send you a link to reset your password.</p>
          )}
          {view === 'reset' && <p>Use at least 10 characters for your new password.</p>}
          {view === 'sent' && (
            <p>
              If there’s an account for <strong>{email}</strong>, a password reset link is on its
              way.
            </p>
          )}
          <Thread sent={busy || view === 'sent' ? 1 : filled * 0.8} />
        </div>
        <div className="auth-side">
          <Onlookers
            eyes={
              enteringPassword || revealed
                ? 'shut'
                : notice?.success || view === 'sent'
                  ? 'happy'
                  : 'open'
            }
            reading={typing}
          />
          <form
            key={view}
            className="auth-form"
            noValidate
            onSubmit={submit}
            onFocus={(event) => setTyping(event.target.matches('input'))}
            onBlur={() => setTyping(false)}
            onInput={(event) => {
              const inputs = [...event.currentTarget.querySelectorAll('input')]
              setFilled(inputs.filter((input) => input.value).length / inputs.length)
              if (notice && !notice.expired) setNotice(null)
            }}
          >
            {signingUp && (
              <div className="auth-field">
                <label htmlFor="auth-name">Name</label>
                <input
                  id="auth-name"
                  name="name"
                  placeholder="Your name"
                  autoComplete="name"
                  maxLength={55}
                  required
                  readOnly={busy}
                  {...validation('name')}
                />
              </div>
            )}
            {view !== 'reset' && view !== 'sent' && (
              <div className="auth-field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  readOnly={busy}
                  {...validation('email')}
                />
              </div>
            )}
            {(signingIn || signingUp || view === 'reset') && !notice?.expired && (
              <div className="auth-field">
                <div className="auth-row">
                  <label htmlFor="auth-password">
                    {view === 'reset' ? 'New password' : 'Password'}
                  </label>
                  {signingIn && (
                    <button
                      type="button"
                      className="auth-link"
                      disabled={busy}
                      onClick={() => go('forgot')}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="auth-password">
                  <input
                    id="auth-password"
                    name="password"
                    type={revealed ? 'text' : 'password'}
                    minLength={signingIn ? undefined : 10}
                    required
                    readOnly={busy}
                    placeholder={signingIn ? 'Enter your password' : 'At least 10 characters'}
                    autoComplete={signingIn ? 'current-password' : 'new-password'}
                    onFocus={() => setEnteringPassword(true)}
                    onBlur={() => setEnteringPassword(false)}
                    {...validation('password')}
                  />
                  <button
                    type="button"
                    aria-label={revealed ? 'Hide password' : 'Show password'}
                    aria-controls="auth-password"
                    onClick={() => setRevealed(!revealed)}
                  >
                    {revealed ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>
            )}
            {notice && (
              <p
                id="auth-notice"
                className="auth-notice"
                role={notice.success ? 'status' : 'alert'}
              >
                {notice.text}
              </p>
            )}
            <button className="button auth-submit" type="submit" disabled={busy} aria-busy={busy}>
              {notice?.expired ? 'Request a new link' : action}
              {busy ? <LoaderCircle className="auth-spin" size={18} /> : <ArrowRight size={18} />}
            </button>
            <div className="auth-switch">
              {signingIn ? 'New to Tandem?' : signingUp ? 'Already have an account?' : null}
              <button
                type="button"
                className="auth-link"
                disabled={busy}
                onClick={() => go(signingIn ? 'signup' : view === 'sent' ? 'forgot' : 'signin')}
              >
                {signingIn ? (
                  'Create an account'
                ) : signingUp ? (
                  'Sign in'
                ) : view === 'sent' ? (
                  'Use another email'
                ) : (
                  <>
                    <ArrowLeft size={15} />
                    Back to sign in
                  </>
                )}
              </button>
            </div>
            <p className="auth-switch">
              <a className="auth-link" href="/privacy.html">
                Privacy notice
              </a>
            </p>
          </form>
        </div>
      </div>
    </section>
  )
}
