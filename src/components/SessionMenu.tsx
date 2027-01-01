import * as Menu from '@radix-ui/react-dropdown-menu'
import { useRef, useState, type Ref, type RefObject } from 'react'
import {
  BookOpen,
  ChevronDown,
  Download,
  Ellipsis,
  LoaderCircle,
  Lock,
  LockOpen,
  LogOut,
  MessageCircleCheck,
  Pencil,
  Pin,
  Trash2,
  Users,
} from 'lucide-react'
import type { Session } from '../../core/types.ts'
import { exportTranscript } from '../imports/session.js'
import { isStarting, sessionMarkdown } from '../session.ts'
import { download, type Store } from '../store.ts'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import './message-menu.css'
import './session-menu.css'

type Props = { store: Store; session: Session; sidebar?: boolean }

// Owner decision on #23: deleting a shared session also removes it for everyone invited.
export function deleteCopy(session: Pick<Session, 'guest' | 'shared' | 'members'>) {
  if (session.guest)
    return {
      title: 'Leave session?',
      body: 'You’ll lose access to this session. You’ll need its invite link to rejoin.',
      action: 'Leave',
    }
  const shared = session.shared || !!session.members?.length
  return {
    title: 'Delete session?',
    body:
      'This session and its drafts will be permanently deleted' +
      (shared ? ' for you and everyone you invited' : '') +
      '. This can’t be undone.',
    action: 'Delete',
  }
}

export function DeleteActions({
  action,
  busy,
  cancel,
  confirm,
  cancelRef,
}: {
  action: string
  busy: boolean
  cancel: () => void
  confirm: () => void
  cancelRef?: Ref<HTMLButtonElement>
}) {
  return (
    <footer className="modal-footer">
      <Button ref={cancelRef} variant="outline" type="button" onClick={cancel}>
        Cancel
      </Button>
      <Button className="danger-confirm" type="button" disabled={busy} onClick={confirm}>
        {action}
      </Button>
    </footer>
  )
}

export function DeleteConfirm({
  store,
  session,
  cancelRef,
  close,
}: {
  store: Pick<Store, 'run' | 'deleteSession'>
  session: Session
  cancelRef: RefObject<HTMLButtonElement | null>
  close: () => void
}) {
  const copy = deleteCopy(session)
  return (
    <Dialog
      title={copy.title}
      description={copy.body}
      role="alertdialog"
      initialFocus={cancelRef}
      close={close}
    >
      <DeleteActions
        action={copy.action}
        busy={store.run?.id === session.id}
        cancelRef={cancelRef}
        cancel={close}
        confirm={() => {
          close()
          store.deleteSession(session)
        }}
      />
    </Dialog>
  )
}

export function SessionMenu({ store, session, sidebar }: Props) {
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const rename = useRef(false)
  const remove = useRef(false)
  const temporary = session === store.temporary
  const title = temporary ? 'Temporary session' : session.title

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

  // There is nothing to do with it yet.
  if (temporary && isStarting(session)) return <span className="title">{title}</span>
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
            // Open after the menu has returned focus to its trigger, so closing the dialog goes back there.
            if (remove.current) {
              remove.current = false
              setConfirming(true)
            }
          }}
        >
          <SessionActions
            store={store}
            session={session}
            onRename={() => {
              rename.current = true
            }}
            onDelete={() => {
              remove.current = true
            }}
          />
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
  const confirm = confirming && (
    <DeleteConfirm
      store={store}
      session={session}
      cancelRef={cancel}
      close={() => setConfirming(false)}
    />
  )
  if (!sidebar)
    return (
      <>
        {menu}
        {confirm}
      </>
    )
  // On screen, the conversation shows it already.
  const replying = store.run?.id === session.id && (store.directory || session !== store.session)
  return (
    <div className={'session' + (session === store.session ? ' selected' : '')}>
      <button
        onClick={() => store.use(session)}
        title={title}
        aria-label={
          (title === 'New session' ? 'Resume untitled session' : title) + (replying ? ', replying' : '')
        }
      >
        <span className="truncate">{title}</span>
        {replying && <LoaderCircle size={14} className="replying" />}
        {(session.guest || session.shared) && <Users className="shared-mark" aria-label="Shared" />}
      </button>
      {menu}
      {confirm}
    </div>
  )
}

function SessionActions({
  store,
  session,
  onRename,
  onDelete,
}: Props & { onRename: () => void; onDelete: () => void }) {
  const busy = store.run?.id === session.id
  const temporary = session === store.temporary
  return (
    <>
      {temporary ? (
        !isStarting(session) && (
          <Menu.Item onSelect={store.keep}>
            <MessageCircleCheck /> Keep session
          </Menu.Item>
        )
      ) : (
        <Menu.Item onSelect={() => store.pin(session)}>
          <Pin /> {session.pinned ? 'Unpin' : 'Pin'}
        </Menu.Item>
      )}
      {!session.guest && !temporary && (
        <Menu.Item onSelect={onRename}>
          <Pencil /> Rename
        </Menu.Item>
      )}
      {!session.guest &&
        !temporary &&
        !isStarting(session) &&
        (store.unlocked.has(session.id) ? (
          <Menu.Item onSelect={() => void store.removeLock(session)}>
            <LockOpen /> Remove lock
          </Menu.Item>
        ) : (
          <Menu.Item disabled={busy} onSelect={() => void store.lockSession(session)}>
            <Lock /> Lock session
          </Menu.Item>
        ))}
      {!isStarting(session) && (
        <>
          <Menu.Item onSelect={() => download(exportTranscript(session), session.title + '.json')}>
            <Download /> Download conversation
          </Menu.Item>
          <Menu.Item onSelect={() => void store.markdown(session, sessionMarkdown(session))}>
            <BookOpen /> Export Markdown
          </Menu.Item>
        </>
      )}
      <Menu.Separator />
      <Menu.Item className="delete-session" disabled={busy} onSelect={onDelete}>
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
