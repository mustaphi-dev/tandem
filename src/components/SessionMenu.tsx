import * as Menu from '@radix-ui/react-dropdown-menu'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  BookOpen,
  ChevronDown,
  Download,
  Ellipsis,
  Link2,
  Link2Off,
  LogOut,
  MessageSquare,
  Pencil,
  Pin,
  Trash2,
  Users,
} from 'lucide-react'
import { isUntouched } from '../session.ts'
import type { Session } from '../../core/types.ts'
import { exportTranscript } from '../imports/session.js'
import { sessionMarkdown } from '../session.ts'
import { download, type Store } from '../store.ts'
import './message-menu.css'
import './session-menu.css'

type Props = { store: Store; session: Session; sidebar?: boolean }

export function SessionMenu({ store, session, sidebar }: Props) {
  const [renaming, setRenaming] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const rename = useRef(false)
  const title = session.title

  if (renaming) {
    return (
      <input
        className={sidebar ? 'session-rename row-rename' : 'session-rename title-rename'}
        aria-label="Session name"
        defaultValue={title}
        maxLength={200}
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Escape') event.currentTarget.value = title
          event.currentTarget.blur()
          requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
        }}
        onBlur={(event) => {
          const next = event.currentTarget.value.trim()
          if (next && next !== session.title) {
            session.title = next
            store.save(session)
          }
          setRenaming(false)
        }}
      />
    )
  }

  const menu = (
    <Menu.Root modal={false}>
      <Menu.Trigger
        ref={trigger}
        className={sidebar ? 'iconbtn muted' : 'title'}
        aria-label={sidebar ? 'Options for ' + title : title + ', session options'}
      >
        {sidebar ? (
          <Ellipsis size={17} />
        ) : (
          <>
            <span className="truncate">{title}</span>
            <ChevronDown size={16} />
          </>
        )}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="action-menu session-menu"
          aria-label={'Session options for ' + title}
          align="start"
          sideOffset={5}
          collisionPadding={10}
          loop
          hideWhenDetached
          onCloseAutoFocus={(event) => {
            if (rename.current) {
              event.preventDefault()
              rename.current = false
              setRenaming(true)
            }
          }}
        >
          <SessionActions
            store={store}
            session={session}
            onRename={() => {
              rename.current = true
            }}
          />
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
  if (!sidebar) return menu
  return (
    <div className={'session' + (session === store.session ? ' selected' : '')}>
      <button
        onClick={() => store.use(session)}
        title={title}
        aria-label={title === 'New session' ? 'Resume untitled session' : title}
      >
        {session.guest || session.shared ? <Users size={16} /> : <MessageSquare size={16} />}
        <span className="truncate">{title}</span>
        {session.pinned && <Pin size={14} className="pin-mark" />}
      </button>
      {menu}
    </div>
  )
}

function SessionActions({ store, session, onRename }: Props & { onRename: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const cancel = useRef<HTMLDivElement>(null)
  const busy = store.run?.id === session.id
  useLayoutEffect(() => {
    if (confirming) cancel.current?.focus({ preventScroll: true })
  }, [confirming])

  if (confirming)
    return (
      <>
        <Menu.Label className="delete-prompt">
          {session.guest
            ? 'Leave “' + session.title + '”? You need a new invite to rejoin.'
            : 'Delete “' + session.title + '” and its drafts?'}
        </Menu.Label>
        <Menu.Separator />
        <Menu.Item ref={cancel}>Cancel</Menu.Item>
        <Menu.Item
          className="delete-session"
          disabled={busy}
          onSelect={() => store.deleteSession(session)}
        >
          {session.guest ? <LogOut /> : <Trash2 />} {session.guest ? 'Leave' : 'Delete'}
        </Menu.Item>
      </>
    )
  return (
    <>
      <Menu.Item onSelect={() => store.pin(session)}>
        <Pin /> {session.pinned ? 'Unpin' : 'Pin'}
      </Menu.Item>
      {!session.guest && (
        <Menu.Item onSelect={onRename}>
          <Pencil /> Rename
        </Menu.Item>
      )}
      {!session.guest && !isUntouched(session) && (
        <Menu.Item onSelect={() => void store.share(session)}>
          <Link2 /> Copy invite link
        </Menu.Item>
      )}
      {session.shared && (
        <Menu.Item onSelect={() => void store.stopSharing(session)}>
          <Link2Off /> Stop sharing
        </Menu.Item>
      )}
      <Menu.Item onSelect={() => download(exportTranscript(session), session.title + '.json')}>
        <Download /> Download conversation
      </Menu.Item>
      <Menu.Item onSelect={() => void store.markdown(session, sessionMarkdown(session))}>
        <BookOpen /> Export Markdown
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item
        className="delete-session"
        disabled={busy}
        onSelect={(event) => {
          event.preventDefault()
          setConfirming(true)
        }}
      >
        {session.guest ? (
          <>
            <LogOut /> Leave session
          </>
        ) : (
          <>
            <Trash2 /> Delete session
          </>
        )}
      </Menu.Item>
    </>
  )
}
