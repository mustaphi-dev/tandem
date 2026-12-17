import { useState, type FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { backend, currentUser, describe } from '../account.ts'
import { modelMark } from '../marks.ts'
import { Button } from './ui/button'
import './auth.css'
type View = 'signin' | 'signup' | 'forgot' | 'reset'
const copy: Record<View, [string, string, string]> = {
  signin: ['Welcome back', 'Sign in to pick up where you left off.', 'Sign in'],
  signup: [
    'Create your account',
    'Bring several AI models into one conversation and one shared draft.',
    'Create account',
  ],
  forgot: ['Reset your password', 'We’ll email you a link to choose a new password.', 'Send reset link'],
  reset: ['Choose a new password', 'Use at least 10 characters.', 'Save password'],
}
// The password reset email links back here with ?token=.
export function AuthPage({ token, onSignedIn }: { token?: string | null; onSignedIn: () => void }) {
  const [view, setView] = useState<View>(token ? 'reset' : 'signin')
  const [status, setStatus] = useState({ text: '', ok: false })
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [title, intro, action] = copy[view]
  const invited = !!sessionStorage.getItem('tandem.join') && (view === 'signin' || view === 'signup')
  const line = invited ? 'You’ve been invited to a shared session. ' + action + ' to join.' : intro
  function go(next: View) {
    setView(next)
    setSentTo('')
    setStatus({ text: '', ok: false })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget
    for (const input of form.querySelectorAll('input'))
      if (!input.checkValidity()) {
        setStatus({
          ok: false,
          text:
            input.type === 'email'
              ? 'Enter a valid email address.'
              : input.name === 'password'
                ? 'Use at least 10 characters for your password.'
                : 'Fill in every field.',
        })
        return input.focus()
      }
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    const email = data.email?.trim()
    const auth = backend().auth
    setBusy(true)
    setStatus({ text: '', ok: false })
    const result =
      view === 'signin'
        ? await auth.signIn.email({ email, password: data.password })
        : view === 'signup'
          ? await auth.signUp.email({ email, password: data.password, name: data.name.trim() })
          : view === 'forgot'
            ? await auth.requestPasswordReset({ email, redirectTo: location.origin + '/' })
            : await auth.resetPassword({ token: token!, newPassword: data.password })
    setBusy(false)
    if (result.error) return setStatus({ text: describe(result.error), ok: false })
    if (view === 'forgot') return setSentTo(email)
    if (view === 'reset') {
      setView('signin')
      return setStatus({ text: 'Password saved. Sign in with your new password.', ok: true })
    }
    if (await currentUser()) onSignedIn()
    else setStatus({ text: 'Something went wrong. Try again.', ok: false })
  }
  return (
    <section className="auth-page" aria-label="Sign in to Tandem">
      <header className="auth-nav">
        <a className="wordmark" href="/">
          <img src="/assets/mark.svg" width={35} height={35} alt="" />
          Tandem
        </a>
      </header>
      <div className="auth-layout">
        <div className="auth-pitch">
          <h1>
            Think in <em>Tandem.</em>
          </h1>
          <p>
            Several models in one conversation.
            <br />
            One shared draft.
          </p>
          <span className="partners" aria-hidden="true">
            {['GPT', 'DeepSeek', 'Mistral', 'Nova', 'Qwen'].map((family) => (
              <img key={family} src={modelMark(family)} alt="" data-family={family} width={34} height={34} />
            ))}
          </span>
        </div>
        <form
          key={view}
          className="auth-card"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) void submit(e)
          }}
        >
          {sentTo ? (
            <>
              <h2>Check your inbox</h2>
              <p>
                A reset link is sent only if <span className="auth-address">{sentTo}</span> has an
                account. If it doesn’t, create one.
              </p>
            </>
          ) : (
            <>
              <h2>{title}</h2>
              <p>{line}</p>
              {view === 'signup' && (
                <label>
                  Name
                  <input name="name" autoComplete="name" maxLength={55} required autoFocus />
                </label>
              )}
              {view !== 'reset' && (
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    autoFocus={view !== 'signup'}
                  />
                </label>
              )}
              {view !== 'forgot' && (
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    minLength={10}
                    required
                    autoFocus={view === 'reset'}
                    autoComplete={view === 'signin' ? 'current-password' : 'new-password'}
                  />
                </label>
              )}
              <p className={'auth-status' + (status.ok ? ' ok' : '')} role="alert">
                {status.text}
              </p>
              <Button type="submit" disabled={busy} aria-busy={busy}>
                {busy && <LoaderCircle className="auth-spin" size={18} aria-hidden />}
                {action}
              </Button>
            </>
          )}
          <div className="auth-links">
            {sentTo ? (
              <>
                <button type="button" className="basic" onClick={() => go('signin')}>
                  Back to sign in
                </button>
                <button type="button" className="basic" onClick={() => go('signup')}>
                  Create an account
                </button>
              </>
            ) : view === 'signin' ? (
              <>
                <button type="button" className="basic" onClick={() => go('forgot')}>
                  Forgot password?
                </button>
                <button type="button" className="basic" onClick={() => go('signup')}>
                  Create an account
                </button>
              </>
            ) : (
              <button type="button" className="basic" onClick={() => go('signin')}>
                Back to sign in
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  )
}
