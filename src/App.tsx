import { useLayoutEffect, useEffect, useSyncExternalStore } from 'react'
import {
  BookOpen,
  CircleQuestionMark,
  MessageCircleCheck,
  MessageCircleDashed,
  PanelLeft,
  PanelRight,
  X,
  FolderOpen,
  Plug,
  Search,
  SquarePen,
  Menu,
} from 'lucide-react'
import { accessOf, isStarting } from './session.ts'
import { panelStart, Store } from './store.ts'
import { BrandMark } from './components/BrandMark'
import { Files } from './components/Files'
import { takeIdea } from './idea.ts'
import { mountWelcome } from './welcome.js'
import {
  installedApp,
  newSessionKeys,
  newSessionShortcut,
  panelShortcut,
  searchShortcut,
} from './shortcuts.js'
import { splitController } from './split.js'
import { readyVoice } from './voice.ts'
import { onChoice, remember } from './remember.ts'
import { readyTools } from './tools.ts'
import { ContextPanel } from './components/Context'
import { Transcript } from './components/Transcript'
import { Composer } from './components/Composer'
import { DraftPanel } from './components/DraftPanel'
import { Integrations } from './components/Integrations'
import { SettingsPage } from './components/SettingsPage'
import { SessionList } from './components/SessionList'
import { SessionMenu } from './components/SessionMenu'
import { ShareMenu, usePublicPage } from './components/ShareMenu'
import { Usage } from './components/Usage'
import { Dialogs } from './components/Dialogs'
import { LockDialog } from './components/LockDialog'
import { Avatar } from './components/Avatar'
import { Button, IconButton } from './components/ui/button'
export { Store, refreshSignIn } from './store.ts'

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
          onClick={() => store.create()}
        >
          <SquarePen />
          New session
          <kbd aria-hidden="true">{newSessionKeys(/Mac/.test(navigator.platform), installedApp())}</kbd>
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
    // The privacy notice is a plain page outside the app, so it reads the choice from here.
    remember('tandem.theme', theme)
    if (theme !== 'System') return
    const query = matchMedia('(prefers-color-scheme: dark)')
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [theme])
}
export function App({ store }: { store: Store }) {
  useTheme(store.db.theme)
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  const { session: s } = store
  const empty = !s.messages.length
  const canEdit = accessOf(s) !== 'view'
  const temporary = s === store.temporary
  const { page, setPage, sharing } = usePublicPage(s)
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
    // Paper is narrow too, so printing must not count as a smaller screen and close the panels.
    const narrow = matchMedia('screen and (max-width:1080px)'),
      small = matchMedia('screen and (max-width:820px)')
    const printing = () => !!document.getElementById('print')
    narrow.onchange = () => {
      if (printing()) return
      store.left = panelStart()
      store.refresh()
    }
    small.onchange = () => {
      if (printing()) return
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
  // After everything the page itself needs.
  useEffect(() => {
    void readyTools()
    const timer = setTimeout(() => void readyVoice(), 5000)
    const stop = onChoice(() => void readyVoice())
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [])
  useEffect(() => {
    if (location.hash) document.title = store.pageTitle + ' · Tandem'
  }, [store.pageTitle])
  const open = store.right || store.contextOpen
  const layout = [
    empty ? 'first-turn' : '',
    store.left ? 'show-side' : 'collapsed',
    open ? 'doc-tab' : 'hide-doc',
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
            {/* One place, two uses: start or end an unsaved session, then keep it. */}
            {temporary && !isStarting(s) ? (
              <IconButton label="Keep session" onClick={store.keep}>
                <MessageCircleCheck />
              </IconButton>
            ) : (
              <IconButton
                label={isStarting(s) ? 'Temporary session' : 'New temporary session'}
                aria-pressed={isStarting(s) ? temporary : undefined}
                onClick={() => void store.toggleTemporary()}
              >
                <MessageCircleDashed />
              </IconButton>
            )}
            {/* These two come with the panel, after the temporary session button. */}
            {open && !store.unlocked.has(s.id) && !temporary && (
              <ShareMenu key={s.id} store={store} page={page} setPage={setPage} sharing={sharing} />
            )}
            {open && (canEdit || store.contextOpen) && (
              <IconButton
                label={store.contextOpen ? 'Close shared context' : 'Shared context'}
                aria-expanded={store.contextOpen}
                onClick={() => store.showContext(!store.contextOpen)}
              >
                {store.contextOpen ? <X /> : <BookOpen />}
              </IconButton>
            )}
            <IconButton
              className="paneltoggle"
              label={
                open
                  ? store.contextOpen
                    ? 'Hide shared context'
                    : 'Hide synthesis'
                  : 'Show synthesis' + (sharing && ', ' + sharing)
              }
              aria-expanded={open}
              onClick={() => store.toggle('right')}
            >
              <PanelRight />
              {/* While the panel is open, Share itself has this mark. */}
              {!open && sharing && <i className="share-on" aria-hidden="true" />}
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
                {!!i && !open && sharing && (
                  <>
                    <i className="share-on" aria-hidden="true" />
                    <span className="sr-only">, {sharing}</span>
                  </>
                )}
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
      {store.modal === 'lock' ? (
        <LockDialog store={store} />
      ) : (
        store.modal && <Dialogs key={store.modal} store={store} />
      )}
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
