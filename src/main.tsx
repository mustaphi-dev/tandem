// Every stylesheet loads here, in one file, so the order of the rules does not
// depend on which part of the app is downloaded first.
import './landing/brand.css'
import './components/auth.css'
import './components/attachments.css'
import './components/picture.css'
import './components/files.css'
import './components/compare.css'
import './components/public-page.css'
import './components/context.css'
import './components/message-menu.css'
import './components/answers.css'
import './components/review.css'
import './components/settings.css'
import './components/session-menu.css'
import './components/lock.css'
import './style.css'
import './split.css'
import './editor.css'
import './print.css'
import './welcome.css'
import './integrations.css'
import './team.css'
import './components/cookies.css'
import './theme.css'
import { useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { openWorkspace } from './storage.ts'
import { currentUser } from './account.ts'
import { onSessionEnded, request } from './openrouter.ts'
import { AuthPage } from './components/AuthPage'
import { RecoveryPage } from './components/RecoveryPage'
import { Cookies } from './components/Cookies'
import { isLanding } from './routes.ts'

// The workspace is most of the app's code, so people signing in do not wait for it.
const workspaceCode = () => import('./App')
// Signing in. The front page is the landing page, which start.ts loads.
function SignedOut({ token }: { token: string | null }) {
  useLayoutEffect(() => {
    const leave = () => isLanding(location.hash) && location.reload()
    addEventListener('hashchange', leave)
    return () => removeEventListener('hashchange', leave)
  }, [])
  return (
    <div id="workspace">
      <AuthPage token={token} onSignedIn={() => location.reload()} />
    </div>
  )
}
// Browsers draw the focus ring on a button that gets focus back after someone types. It is only
// useful to people moving around with the keyboard, so style.css hides it until they do.
const typing = (e: Event) => (e.target as Element).matches?.('input, textarea, [contenteditable=true]')
addEventListener('pointerdown', () => (document.documentElement.dataset.pointer = ''), true)
addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Tab' || (e.key.startsWith('Arrow') && !typing(e)))
      delete document.documentElement.dataset.pointer
  },
  true,
)
const root = createRoot(document.getElementById('root')!)
// An invite link survives signing in and opens the shared session afterwards.
function rememberInvite() {
  const invite = /^#join=([\w-]+)$/.exec(location.hash)?.[1]
  if (invite) {
    sessionStorage.setItem('tandem.join', invite)
    history.replaceState(null, '', location.pathname + '#workspace')
  }
}
async function acceptInvite() {
  const pending = sessionStorage.getItem('tandem.join')
  if (!pending) return ''
  sessionStorage.removeItem('tandem.join')
  try {
    const response = await request('join', { token: pending }, AbortSignal.timeout(20000))
    const { session, name } = await response.json()
    sessionStorage.setItem('tandem.active', session)
    return 'You joined ' + name + '’s session.'
  } catch (e) {
    return (e as Error).message
  }
}
window.addEventListener('hashchange', () => /^#(join|read)=/.test(location.hash) && location.reload())
async function start() {
  // The part after # is never sent to a server or read by search engines.
  const page = /^#read=([\w-]{24})$/.exec(location.hash)?.[1]
  const token = new URLSearchParams(location.search).get('token')
  let signedIn = false
  let expired = false
  // An address inside the workspace: fetch its code while the sign-in is checked.
  if (location.hash && !page) void workspaceCode().catch(() => {})
  try {
    if (page) {
      const { PublicPage } = await import('./components/PublicPage')
      root.render(<PublicPage token={page} />)
      addEventListener('hashchange', () => location.reload())
      return true
    }
    rememberInvite()
    if (token) history.replaceState(null, '', location.pathname + '#workspace')
    if (token || !(await currentUser())) {
      // The check failed on the front page and has now worked.
      if (isLanding(location.hash, location.search)) return (location.reload(), true)
      root.render(<SignedOut token={token} />)
      return true
    }
    signedIn = true
    // During bootstrap a rejected token must not trigger a page reload loop.
    onSessionEnded(() => {
      expired = true
    })
    const [{ App, Store, refreshSignIn }, { joined, workspace }] = await Promise.all([
      workspaceCode(),
      acceptInvite().then(async (joined) => ({ joined, workspace: await openWorkspace() })),
    ])
    if (expired) throw new Error('Session ended')
    const store = new Store(workspace)
    onSessionEnded(() => location.reload())
    // Start background work only once the workspace is usable.
    // With no backend URL accessToken() is always '': there is no sign-in to refresh.
    if (import.meta.env.AMPLIFY_BACKEND_URL)
      setInterval(() => void refreshSignIn(() => location.reload()), 10 * 60000)
    setInterval(() => void store.poll(), 4000)
    root.render(<App store={store} />)
    if (joined) store.toast(joined)
    return true
  } catch {
    root.render(<RecoveryPage signedIn={signedIn} expired={expired} retry={start} />)
    return false
  }
}
document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
void start()
// Apart from the page, so it is asked on every one of them and stays while they change.
const asked = document.body.appendChild(document.createElement('div'))
createRoot(asked).render(<Cookies />)
