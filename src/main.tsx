import { useLayoutEffect, useEffect, useSyncExternalStore } from 'react'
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
  MessageSquare,
  Ellipsis,
  ChevronDown,
  Settings,
  Menu,
} from 'lucide-react'
import { Store } from './store.ts'
import { openWorkspace } from './storage.ts'
import { mountWelcome } from './welcome.js'
import { panelShortcut, searchShortcut } from './shortcuts.js'
import { splitController } from './split.js'
import { Transcript } from './components/Transcript'
import { Composer } from './components/Composer'
import { DraftPanel } from './components/DraftPanel'
import { Integrations } from './components/Integrations'
import { SettingsPage } from './components/SettingsPage'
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
          <img src="/assets/mark.svg" width={32} alt="" />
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
        {!!history.length && <h2>Sessions</h2>}
        {history.map((s) => (
          <div className={'session' + (s === store.session ? ' selected' : '')} key={s.id}>
            <button
              onClick={() => store.use(s)}
              title={s.title}
              aria-label={s.title === 'New session' ? 'Resume untitled session' : s.title}
            >
              <MessageSquare size={16} />
              <span className="truncate">{s.title}</span>
            </button>
            <IconButton
              label={'Options for ' + s.title}
              onClick={() => {
                store.use(s)
                store.show('session')
              }}
            >
              <Ellipsis size={17} />
            </IconButton>
          </div>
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
function App({ store }: { store: Store }) {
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
    mountWelcome({
      enter: () => store.db.enter,
      title: () => store.pageTitle + ' · Tandem',
      home: () => store.show(null),
      open: store.openRoute,
      begin: (text: string) => store.create(text),
    })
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
        document.querySelector('dialog[open], [role="menu"]')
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
        document.querySelector('dialog[open], [role="menu"]')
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
          <button
            className="title"
            aria-label={s.title + ', session options'}
            onClick={() => store.show('session')}
          >
            <span className="truncate">{s.title}</span>
            <ChevronDown size={16} />
          </button>
          <div className="top-actions">
            <button
              className="context"
              aria-label="Edit shared context"
              onClick={() => store.show('context')}
            >
              <BookOpen size={18} />
              <span>Shared context</span>
            </button>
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
            <Transcript key={s.id} store={store} />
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
const root = createRoot(document.getElementById('root')!)
async function start() {
  try {
    const store = new Store(await openWorkspace())
    root.render(<App store={store} />)
  } catch (e) {
    root.render(
      <section className="intro">
        <h1>Unable to open Tandem</h1>
        <p>{(e as Error).message}</p>
        <Button onClick={() => location.reload()}>Retry</Button>{' '}
        <Button variant="outline" asChild>
          <a target="_top" href="/signin-with-chatgpt?return_to=/">
            Sign in
          </a>
        </Button>
      </section>,
    )
  }
}
void start()
