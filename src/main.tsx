import { useLayoutEffect, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  HelpCircle,
  FileInput,
  PanelLeft,
  PanelRight,
  Plus,
  Plug,
  Search,
  Settings,
  Menu,
} from 'lucide-react'
import { accessOf } from './session.ts'
import { Store } from './store.ts'
import { openWorkspace } from './storage.ts'
import { accessToken, currentUser, signOut } from './account.ts'
import { onSessionEnded, request } from './openrouter.ts'
import { BrandMark } from './components/BrandMark'
import { AuthPage } from './components/AuthPage'
import { takeIdea } from './idea.ts'
import { mountWelcome } from './welcome.js'
import { panelShortcut, searchShortcut } from './shortcuts.js'
import { splitController } from './split.js'
import { ContextPanel } from './components/Context'
import { Transcript } from './components/Transcript'
import { Composer } from './components/Composer'
import { DraftPanel } from './components/DraftPanel'
import { Integrations } from './components/Integrations'
import { SettingsPage } from './components/SettingsPage'
import { SessionMenu } from './components/SessionMenu'
import { ShareMenu } from './components/ShareMenu'
import { Dialogs } from './components/Dialogs'
import { Avatar } from './components/Avatar'
import { Button, IconButton } from './components/ui/button'
import './style.css'
import './split.css'
import './editor.css'
import './imports/import.css'
import './panels.css'
import './welcome.css'
import './integrations.css'
import './team.css'
import './theme.css'
import './react.css'
function Sidebar({ store }: { store: Store }) {
  const { db, history } = store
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
        <IconButton label="Close sidebar" onClick={() => store.toggle('left')}>
          <PanelLeft size={19} />
        </IconButton>
      </div>
      <div className="side-top">
        <Button className="new" onClick={() => store.create()}>
          <Plus size={17} />
          New session
        </Button>
        <button className="navitem search" onClick={() => store.show('search')}>
          <Search size={17} />
          Search <kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <button className="navitem" onClick={() => store.importChat(true)}>
          <FileInput size={17} />
          Import conversation
        </button>
      </div>
      <div id="history">
        {history.some((s) => s.pinned) && <h2>Pinned</h2>}
        {history
          .filter((s) => s.pinned)
          .map((s) => (
            <SessionMenu key={s.id} store={store} session={s} sidebar />
          ))}
        {history.some((s) => !s.pinned) && <h2>Sessions</h2>}
        {history
          .filter((s) => !s.pinned)
          .map((s) => (
            <SessionMenu key={s.id} store={store} session={s} sidebar />
          ))}
      </div>
      <div className="bottomnav">
        <button
          className="navitem"
          data-act="integrations"
          onClick={() => store.navigate('integrations')}
        >
          <Plug size={18} />
          Integrations
        </button>
        <button className="navitem" onClick={() => store.show('help')}>
          <HelpCircle size={18} />
          Help & shortcuts
        </button>
        <button
          className="me"
          title="Settings"
          aria-label="Settings"
          onClick={() => store.navigate('settings')}
        >
          <Avatar family="You" name={db.name} />
          <span className="truncate">{db.name}</span>
          <Settings size={17} />
        </button>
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
      defaults: () => ({
        defaultMode: store.db.defaults.mode,
        families: [...new Set(store.pool.team.map((agent) => agent.family))],
      }),
      begin: store.create,
    })
    const pending = takeIdea(sessionStorage)
    if (pending) store.create(pending.text, pending.mode)
    const narrow = matchMedia('(max-width:1080px)'),
      small = matchMedia('(max-width:820px)')
    narrow.onchange = () => {
      store.left = !narrow.matches
      store.refresh()
    }
    small.onchange = () => {
      store.right = !small.matches && store.hasDraft
      store.expanded = false
      store.refresh()
    }
    // Handle search before an editor or the browser can consume Command/Control + K.
    const search = (e: KeyboardEvent) => {
      if (!location.hash || !searchShortcut(e)) return
      if (
        (store.modal && store.modal !== 'search') ||
        document.querySelector('dialog[open], [role="menu"], .attachment-flyout:popover-open')
      )
        return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) store.show(store.modal === 'search' ? null : 'search')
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
          store.contextOpen = false
          store.refresh()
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
    store.right ? 'doc-tab' : 'hide-doc',
    store.expanded ? 'expanded' : '',
    store.directory ? 'directory' : '',
    store.page === 'settings' ? 'settings-page' : '',
  ].join(' ')
  return (
    <div id="workspace" className={layout} data-text-size={store.db.textSize}>
      <div id="shade" onClick={() => store.toggle('left')} />
      <Sidebar store={store} />
      {store.page === 'settings' ? (
        <SettingsPage store={store} />
      ) : (
        store.directory && <Integrations key={store.page} store={store} />
      )}
      <main>
        <header id="topbar">
          <IconButton label="Open sidebar" className="reopen" onClick={() => store.toggle('left')}>
            <Menu size={19} />
          </IconButton>
          <SessionMenu key={s.id} store={store} session={s} />
          <div className="top-actions">
            <ShareMenu store={store} />
            {accessOf(s) !== 'view' && (
              <button
                className={store.contextOpen ? 'context on' : 'context'}
                aria-label="Edit shared context"
                aria-expanded={store.contextOpen}
                onClick={() => {
                  store.contextOpen = !store.contextOpen
                  store.modal = null
                  store.refresh()
                }}
              >
                <BookOpen size={18} />
                <span>Shared context</span>
              </button>
            )}
            <button
              className={'paneltoggle basic' + (store.right || empty ? '' : ' off')}
              title={store.right ? 'Hide synthesis' : 'Show synthesis'}
              aria-label={store.right ? 'Hide synthesis' : 'Show synthesis'}
              onClick={() => store.toggle('right')}
            >
              <PanelRight size={17} />
              {!empty && !store.right && 'Show synthesis'}
            </button>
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
            {store.contextOpen ? (
              <ContextPanel key={s.id} store={store} />
            ) : (
              <Transcript key={s.id} store={store} />
            )}
            <Composer key={'composer' + s.id} store={store} />
          </section>
          <div
            id="splitter"
            role="separator"
            aria-label="Resize synthesis"
            aria-orientation="vertical"
            tabIndex={0}
          />
          <section
            id="synthesis"
            className={s.workingDraft !== undefined ? 'editing' : ''}
            aria-label="Final synthesis"
          >
            <DraftPanel key={s.id} store={store} />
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
      signedOut: true,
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
async function acceptInvite() {
  const invite = /^#join=([\w-]+)$/.exec(location.hash)?.[1]
  if (invite) {
    sessionStorage.setItem('tandem.join', invite)
    history.replaceState(null, '', location.pathname + '#workspace')
  }
  const pending = sessionStorage.getItem('tandem.join')
  if (!pending || !(await currentUser())) return ''
  sessionStorage.removeItem('tandem.join')
  try {
    const { session, name } = await (await request('join', { token: pending })).json()
    sessionStorage.setItem('tandem.active', session)
    return 'You joined ' + name + '’s session.'
  } catch (e) {
    return (e as Error).message
  }
}
window.addEventListener('hashchange', () => location.hash.startsWith('#join=') && location.reload())
async function start() {
  const token = new URLSearchParams(location.search).get('token')
  try {
    if (token) history.replaceState(null, '', location.pathname + '#workspace')
    const joined = await acceptInvite()
    const user = token ? null : await currentUser()
    if (!user) return root.render(<SignedOut token={token} />)
    onSessionEnded(() => location.reload())
    // Keeps the image cookie current while the tab sits idle.
    setInterval(() => void accessToken().catch(() => {}), 10 * 60000)
    const store = new Store(await openWorkspace())
    setInterval(() => void store.poll(), 4000)
    root.render(<App store={store} />)
    if (joined) store.toast(joined)
  } catch (e) {
    root.render(
      <section className="gate">
        <h1>Unable to open Tandem</h1>
        <p>The workspace didn’t respond. {(e as Error).message}</p>
        <div>
          <Button onClick={() => location.reload()}>Retry</Button>{' '}
          <Button variant="outline" onClick={() => void signOut().finally(() => location.reload())}>
            Sign out
          </Button>
        </div>
      </section>,
    )
  }
}
document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light'
void start()
