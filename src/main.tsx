import { useLayoutEffect, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  CircleQuestionMark,
  PanelLeft,
  PanelRight,
  FolderOpen,
  Plug,
  Search,
  SquarePen,
  Menu,
} from 'lucide-react'
import { accessOf } from './session.ts'
import { Store, refreshSignIn } from './store.ts'
import { openWorkspace } from './storage.ts'
import { currentUser } from './account.ts'
import { onSessionEnded, request } from './openrouter.ts'
import { BrandMark } from './components/BrandMark'
import { AuthPage } from './components/AuthPage'
import { Files } from './components/Files'
import { PublicPage } from './components/PublicPage'
import { RecoveryPage } from './components/RecoveryPage'
import { takeIdea } from './idea.ts'
import { mountWelcome } from './welcome.js'
import { newSessionShortcut, panelShortcut, searchShortcut } from './shortcuts.js'
import { splitController } from './split.js'
import { ContextPanel } from './components/Context'
import { Transcript } from './components/Transcript'
import { Composer } from './components/Composer'
import { DraftPanel } from './components/DraftPanel'
import { Integrations } from './components/Integrations'
import { SettingsPage } from './components/SettingsPage'
import { SessionList } from './components/SessionList'
import { SessionMenu } from './components/SessionMenu'
import { ShareMenu } from './components/ShareMenu'
import { Usage } from './components/Usage'
import { Dialogs } from './components/Dialogs'
import { Avatar } from './components/Avatar'
import { Button, IconButton } from './components/ui/button'
import './style.css'
import './split.css'
import './editor.css'
import './welcome.css'
import './integrations.css'
import './team.css'
import './theme.css'
function Sidebar({ store }: { store: Store }) {
  const { db } = store
  const integrations = store.page === 'integrations' || store.page === 'accounts'
  return (
    <aside id="sidebar" aria-label="Session history">
      <div className="brand">
        <button
          className="home-brand"
          onClick={() => {
            location.hash = ''
          }}
        >
          <BrandMark />
          Tandem
        </button>
        <IconButton
          label="Search"
          className="search"
          title={'Search (' + (/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl ') + 'K)'}
          onClick={() => store.show('search')}
        >
          <Search />
        </IconButton>
        <IconButton label="Close sidebar" onClick={() => store.toggle('left')}>
          <PanelLeft />
        </IconButton>
      </div>
      <div className="side-top">
        <button
          className={'navitem new' + (store.starting ? ' current' : '')}
          aria-current={store.starting ? 'page' : undefined}
          title={'New session (' + (/Mac/.test(navigator.platform) ? '⌘⇧' : 'Ctrl Shift ') + 'O)'}
          onClick={() => store.create()}
        >
          <SquarePen />
          New session
        </button>
        <button
          className={'navitem' + (integrations ? ' current' : '')}
          aria-current={integrations ? 'page' : undefined}
          data-act="integrations"
          onClick={() => store.navigate('integrations')}
        >
          <Plug />
          Integrations
        </button>
        <button
          className={'navitem' + (store.page === 'files' ? ' current' : '')}
          aria-current={store.page === 'files' ? 'page' : undefined}
          onClick={() => store.navigate('files')}
        >
          <FolderOpen />
          Files
        </button>
      </div>
      <SessionList store={store} />
      <Usage store={store} />
      <div className="bottomnav">
        <button
          className="me"
          title="Settings"
          aria-label={'Settings, ' + db.name}
          aria-current={store.page === 'settings' ? 'page' : undefined}
          onClick={() => store.navigate('settings')}
        >
          <Avatar family="You" name={db.name} />
          <span className="truncate">{db.name}</span>
        </button>
        <IconButton label="Help & shortcuts" className="help" onClick={() => store.show('help')}>
          <CircleQuestionMark />
          {!db.helpSeen && <i aria-hidden="true" />}
        </IconButton>
      </div>
    </aside>
  )
}
function useTheme(theme: 'Light' | 'Dark' | 'System') {
  useLayoutEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const dark =
        theme === 'Dark' || (theme === 'System' && matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    if (theme !== 'System') return
    const query = matchMedia('(prefers-color-scheme: dark)')
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [theme])
}
function App({ store }: { store: Store }) {
  useTheme(store.db.theme)
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const { session: s } = store
  const empty = !s.messages.length
  const canEdit = accessOf(s) !== 'view'
  useLayoutEffect(() => {
    const el = (key: string) => document.getElementById(key)!
    splitController({
      divider: el('splitter'),
      panel: el('synthesis'),
      panes: document.querySelector('.panes'),
      onResize: () => {},
    })
    const unmount = mountWelcome({
      title: () => store.pageTitle + ' · Tandem',
      home: () => store.show(null),
      open: store.openRoute,
      store,
    })
    const pending = takeIdea(sessionStorage)
    if (pending) store.create(pending.text, pending.mode, pending)
    const narrow = matchMedia('(max-width:1080px)'),
      small = matchMedia('(max-width:820px)')
    narrow.onchange = () => {
      store.left = !narrow.matches
      store.refresh()
    }
    small.onchange = () => {
      store.right = false
      store.expanded = false
      store.refresh()
    }
    // Handle these before an editor or the browser can consume them.
    const search = (e: KeyboardEvent) => {
      const create = newSessionShortcut(e)
      if (!location.hash || !(create || searchShortcut(e))) return
      if (
        (store.modal && store.modal !== 'search') ||
        document.querySelector('dialog[open], [role="menu"], .attachment-flyout:popover-open')
      )
        return
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      if (create) {
        if (store.modal) store.show(null)
        store.create()
      } else store.show(store.modal === 'search' ? null : 'search')
    }
    const keys = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        !location.hash ||
        store.modal ||
        document.querySelector('dialog[open], [role="menu"], .attachment-flyout:popover-open')
      )
        return
      const panel = panelShortcut(e)
      if (panel && (!store.directory || panel === 'left')) {
        e.preventDefault()
        if (!e.repeat) store.toggle(panel)
      }
      if (e.key === 'Escape') {
        if (store.picker !== null) {
          store.picker = null
          store.pendingMention = undefined
          store.refresh()
        } else if (store.contextOpen) {
          store.showContext(false)
        } else if (narrow.matches && store.left) store.toggle('left')
        else if (store.directory) store.back()
        else if (store.expanded) {
          store.expanded = false
          store.refresh()
        }
      }
    }
    addEventListener('keydown', search, true)
    addEventListener('keydown', keys)
    return () => {
      unmount()
      removeEventListener('keydown', search, true)
      removeEventListener('keydown', keys)
    }
  }, [store])
  useEffect(() => {
    if (location.hash) document.title = store.pageTitle + ' · Tandem'
  }, [store.pageTitle])
  const layout = [
    empty ? 'first-turn' : '',
    store.left ? 'show-side' : 'collapsed',
    store.right || store.contextOpen ? 'doc-tab' : 'hide-doc',
    store.expanded && !store.contextOpen ? 'expanded' : '',
    store.directory ? 'directory' : '',
    store.page === 'settings' ? 'settings-page' : '',
    store.contextOpen ? 'context-open' : '',
  ].join(' ')
  return (
    <div id="workspace" className={layout} data-text-size={store.db.textSize}>
      <div id="shade" onClick={() => store.toggle('left')} />
      <Sidebar store={store} />
      {store.page === 'settings' ? (
        <SettingsPage store={store} />
      ) : store.page === 'files' ? (
        <Files store={store} />
      ) : (
        store.directory && <Integrations key={store.page} store={store} />
      )}
      <main>
        <header id="topbar">
          <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
            <Menu />
          </IconButton>
          <SessionMenu key={s.id} store={store} session={s} />
          <div className="top-actions">
            {canEdit && (
              <button
                className={store.contextOpen ? 'context on' : 'context'}
                aria-label="Shared context"
                aria-expanded={store.contextOpen}
                onClick={() => store.showContext(!store.contextOpen)}
              >
                <BookOpen />
                <span>Shared context</span>
              </button>
            )}
            <ShareMenu store={store} />
            <IconButton
              className="paneltoggle"
              label={store.right && !store.contextOpen ? 'Hide synthesis' : 'Show synthesis'}
              aria-expanded={store.right && !store.contextOpen}
              onClick={() => store.toggle('right')}
            >
              <PanelRight />
            </IconButton>
          </div>
        </header>
        {!empty && (
          <div id="mobile-tabs">
            {['Conversation', 'Synthesis'].map((label, i) => (
              <button
                key={label}
                className={store.right === !!i ? 'active' : ''}
                onClick={() => {
                  store.right = !!i
                  store.refresh()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="panes">
          <section id="conversation" aria-label="Conversation">
            <Transcript key={s.id} store={store} />
            <Composer key={'composer' + s.id} store={store} />
          </section>
          <div
            id="splitter"
            role="separator"
            aria-label="Resize panel"
            aria-orientation="vertical"
            tabIndex={0}
          />
          <section
            id="synthesis"
            className={s.workingDraft !== undefined ? 'editing' : ''}
            aria-label={store.contextOpen ? 'Shared context' : 'Final synthesis'}
          >
            {store.contextOpen ? (
              <ContextPanel key={s.id} store={store} />
            ) : (
              <DraftPanel key={s.id} store={store} />
            )}
          </section>
        </div>
      </main>
      {store.modal && <Dialogs key={store.modal} store={store} />}
      {store.error && (
        <div role="alert" className="sync-error">
          {store.error}
          <Button variant="outline" onClick={store.backup}>
            Download workspace
          </Button>
          <Button onClick={() => void store.writer.flush()}>Retry</Button>
        </div>
      )}
      <div id="toast" role="status" className={store.notice ? 'visible' : ''}>
        {store.notice}
      </div>
    </div>
  )
}
// Signed-out visitors see the landing page; the workspace route shows sign-in.
function SignedOut({ token }: { token: string | null }) {
  const [active, setActive] = useState(false)
  const [resetToken, setResetToken] = useState(token)
  useLayoutEffect(() => {
    return mountWelcome({
      title: () => 'Sign in · Tandem',
      home: () => {
        setResetToken(null)
        setActive(false)
      },
      open: () => setActive(true),
    })
  }, [])
  return (
    <div id="workspace">
      {active && <AuthPage token={resetToken} onSignedIn={() => location.reload()} />}
    </div>
  )
}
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
  if (page) {
    root.render(<PublicPage token={page} />)
    addEventListener('hashchange', () => location.reload())
    return true
  }
  const token = new URLSearchParams(location.search).get('token')
  let signedIn = false
  let expired = false
  try {
    rememberInvite()
    if (token) history.replaceState(null, '', location.pathname + '#workspace')
    if (token || !(await currentUser())) {
      root.render(<SignedOut token={token} />)
      return true
    }
    signedIn = true
    // During bootstrap a rejected token must not trigger a page reload loop.
    onSessionEnded(() => {
      expired = true
    })
    const joined = await acceptInvite()
    const workspace = await openWorkspace()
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
document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light'
void start()
