import { canDelete, savedFiles } from '../../core/files.ts'
import {
  Fragment,
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  useId,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  ArrowLeft,
  ChartNoAxesColumn,
  FileText,
  FolderOpen,
  Link2,
  Paperclip,
  Plus,
  X,
  LoaderCircle,
  MessagesSquare,
  Trash2,
} from 'lucide-react'
import type { Attachment, Session } from '../../core/types.ts'
import {
  chartData,
  textTypes,
  tooMuch,
  pasteKind,
  textAttachment,
} from '../../core/attachments.ts'
import { Picture } from './Picture'
import { imageSource, pruneImages } from '../../core/images.ts'
import { documentTypes, readFile } from '../documents.ts'
import { fileTypes, portable } from '../images.ts'
import type { ComposerStore } from '../home.ts'
import type { ToolId } from '../tools.ts'
import { LinkImport, linkTools, readLink, type LinkTool } from './LinkImport'
import { files, linkedNow } from '../live-files.ts'
import { ToolFiles, useTools } from './ToolFiles'
import { GithubLogo, NotionLogo } from './ToolMark'
import { IconButton } from './ui/button'
import { Dialog } from './ui/dialog'
import {
  chatAttachment,
  chatTitle,
  chatTurns,
  pastedChat,
  readChats,
  type Chat,
} from '../imports/chat.ts'
import './attachments.css'
import './files.css'

const osKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const inputFocus = () => document.getElementById('input')?.focus({ preventScroll: true })
type Props = { store: ComposerStore }
type Panel = 'actions' | 'workspace' | 'chats' | 'notion' | LinkTool['id']

// A native, non-modal popover escapes the scroll containers of the panels.
// Align with the entire composer, even when the text or attachments wrap.
export function useAnchor(
  ref: RefObject<HTMLDivElement | null>,
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
  matchComposer = false,
  preferBelow = false,
) {
  useLayoutEffect(() => {
    const popup = ref.current,
      button = anchor.current
    if (!open || !popup || !button) return
    const host = button.closest('.writebox') ?? button
    const screen = window.visualViewport
    function position() {
      const box = host.getBoundingClientRect()
      const top = screen?.offsetTop || 0,
        left = screen?.offsetLeft || 0
      const width = screen?.width || window.innerWidth,
        height = screen?.height || window.innerHeight
      const above = box.top - top - 18,
        below = top + height - box.bottom - 18
      const flip = preferBelow ? below >= 260 || below > above : above < 155 && below > above
      const available = flip ? below : above
      const style = popup!.style
      if (matchComposer) {
        // Match both border edges, including fractional pixels in a resized split view.
        style.width = box.width + 'px'
        style.left = box.left + 'px'
      } else {
        style.maxWidth = Math.max(0, width - 24) + 'px'
        style.left =
          Math.max(left + 12, Math.min(box.left, left + width - popup!.offsetWidth - 12)) + 'px'
      }
      style.top = flip ? box.bottom + 8 + 'px' : 'auto'
      style.bottom = flip ? 'auto' : window.innerHeight - box.top + 8 + 'px'
      popup!.dataset.side = flip ? 'below' : 'above'
      style.maxHeight = Math.max(88, available) + 'px'
    }
    if (!popup.matches(':popover-open')) popup.showPopover()
    position()
    const observer = new ResizeObserver(position)
    for (const el of [host, popup, document.body]) observer.observe(el)
    window.addEventListener('scroll', position, true)
    screen?.addEventListener('resize', position)
    screen?.addEventListener('scroll', position)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', position, true)
      screen?.removeEventListener('resize', position)
      screen?.removeEventListener('scroll', position)
    }
  }, [ref, anchor, open, matchComposer, preferBelow])
}

function Chart({ text }: { text: string }) {
  const { label, points } = chartData(text)
  const high = Math.max(0, ...points.map((p) => p.value)),
    low = Math.min(0, ...points.map((p) => p.value))
  const scale = 100 / (high - low || 1)
  return (
    <figure className="chart-view">
      <figcaption>{label}</figcaption>
      {points.map((row, i) => (
        <div key={i}>
          <span className="truncate" title={row.label}>
            {row.label}
          </span>
          <span className="chart-track">
            <i
              style={{
                left: (Math.min(0, row.value) - low) * scale + '%',
                width: Math.abs(row.value) * scale + '%',
              }}
            />
          </span>
          <b>{row.value.toLocaleString(undefined, { maximumFractionDigits: 8 })}</b>
        </div>
      ))}
    </figure>
  )
}
export function FilePreview({ item, session }: { item: Attachment; session: Session }) {
  if (item.kind === 'deleted') return null
  if (item.kind === 'chart') return <Chart text={item.text} />
  if (item.kind === 'chat')
    return (
      <pre>
        {chatTurns(item)
          .map((m) => m.author + '\n' + m.text)
          .join('\n\n')}
      </pre>
    )
  if (item.kind === 'image') return <img alt={item.name} src={imageSource(session, item.id)} />
  if (item.kind === 'link')
    return /^https?:\/\//i.test(item.url) ? (
      <a href={item.url} target="_blank" rel="noreferrer">
        {item.url}
      </a>
    ) : null
  return <pre>{item.text}</pre>
}
export function FileInfo({ item, session }: { item: Attachment; session: Session }) {
  const icon =
    item.kind === 'chart' ? (
      <ChartNoAxesColumn />
    ) : item.kind === 'link' ? (
      <Link2 />
    ) : item.kind === 'chat' ? (
      <MessagesSquare />
    ) : (
      <FileText />
    )
  const meta =
    item.kind === 'chart'
      ? 'Chart'
      : item.kind === 'link'
        ? 'Link'
        : item.kind === 'image'
          ? item.ai
            ? 'AI picture'
            : ''
          : item.kind === 'chat'
            ? 'Conversation · ' + item.count + ' messages'
            : ''
  // A long name is cut before its ending, so the kind of file always shows.
  const ending = item.kind === 'file' ? item.name.match(/.(\.\w{1,8})$/)?.[1] || '' : ''
  return (
    <>
      {item.kind === 'image' ? (
        <img alt="" src={imageSource(session, item.id)} />
      ) : (
        <span className={'item-symbol ' + item.kind}>{icon}</span>
      )}
      <span className="file-info">
        <span className="file-name" title={item.name}>
          <span className="truncate">{item.name.slice(0, item.name.length - ending.length)}</span>
          {ending}
        </span>
        {meta && <small>{meta}</small>}
      </span>
    </>
  )
}
function Chip({ item, session, remove }: { item: Attachment; session: Session; remove?: () => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null)
  const id = useId()
  useAnchor(popup, anchor, open)
  return (
    <div className={'file-chip ' + item.kind}>
      <button
        className="file-open"
        ref={anchor}
        aria-label={'Preview ' + item.name}
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        onClick={(e) => {
          e.preventDefault()
          setOpen(!open)
        }}
      >
        <FileInfo item={item} session={session} />
      </button>
      {remove && (
        <IconButton className="remove-file" label={'Remove ' + item.name} onClick={remove}>
          <X size={13} />
        </IconButton>
      )}
      {open && (
        <div
          popover="auto"
          id={id}
          ref={popup}
          className="attachment-flyout attachment-preview"
          onToggle={(e) => {
            if (e.newState === 'closed') setOpen(false)
          }}
        >
          <header>
            <b className="truncate">{item.name}</b>
            <IconButton label="Close preview" onClick={() => setOpen(false)}>
              <X size={16} />
            </IconButton>
          </header>
          <FilePreview item={item} session={session} />
        </div>
      )}
    </div>
  )
}

export function AttachmentList({
  items: all,
  session,
  remove,
}: {
  items?: Attachment[]
  session: Session
  remove?: (id: string) => void
}) {
  const items = files(all)
  const made = items.filter((item) => item.kind === 'image' && item.ai)
  const list = useRef<HTMLDivElement>(null)
  const count = items.length
  const previous = useRef(count)
  useLayoutEffect(() => {
    if (remove && count > previous.current && list.current)
      list.current.scrollLeft = list.current.scrollWidth
    previous.current = count
  }, [count, remove])
  if (!count) return null
  const pictures = !!made.length && (
    <div className="pictures">
      {made.map(
        (item) =>
          item.kind === 'image' && (
            <Picture key={item.id} {...item} src={imageSource(session, item.id)} />
          ),
      )}
    </div>
  )
  if (made.length === count) return pictures
  if (!remove)
    return (
      <>
        {pictures}
        <SentFiles items={items.filter((item) => !made.includes(item))} session={session} />
      </>
    )
  return (
    <div ref={list} className="attachment-list">
      {pictures}
      {items.filter((item) => !made.includes(item)).map((item) => (
        <Chip key={item.id} item={item} session={session} remove={() => remove(item.id)} />
      ))}
    </div>
  )
}

/** What came with a message: three photos and three files, and the rest in a dialog. */
export function SentFiles({
  items,
  session,
  all,
}: {
  items: Attachment[]
  session: Session
  all?: boolean
}) {
  const [open, setOpen] = useState(false)
  const draw = (item: Attachment) =>
    item.kind === 'deleted' ? (
      <span key={item.id} className="file-gone">
        File deleted
      </span>
    ) : (
      <Chip key={item.id} item={item} session={session} />
    )
  const most = all ? Infinity : 3
  const photos = items.filter((item) => item.kind === 'image')
  const others = items.filter((item) => item.kind !== 'image')
  return (
    <div className={'sent-files' + (all ? ' modal-body' : '')}>
      {photos.length > 0 && (
        <div className="sent-photos" style={{ '--across': Math.min(photos.length, 4) } as CSSProperties}>
          {photos.slice(0, most).map(draw)}
          {photos.length > most && (
            <button
              className="more-photos"
              aria-label={'Show all ' + photos.length + ' photos'}
              onClick={() => setOpen(true)}
            >
              +{photos.length - most}
            </button>
          )}
        </div>
      )}
      {others.length > 0 && (
        <div className="sent-row">
          {others.slice(0, most).map(draw)}
          {others.length > most && (
            <button
              className="more-files"
              aria-label={'Show all ' + others.length + ' files'}
              onClick={() => setOpen(true)}
            >
              +{others.length - most}
            </button>
          )}
        </div>
      )}
      {open && (
        <Dialog title={items.length + ' files'} close={() => setOpen(false)}>
          <SentFiles items={items} session={session} all />
        </Dialog>
      )}
    </div>
  )
}

/** Repositories and pages the next message can use. They stay for later messages until removed. */
export function LinkedTools({ store }: Props) {
  const s = store.session
  const links = linkedNow(s, store.db.user)
  if (!links.length) return null
  return (
    <ul className="linked-tools" aria-label="Connected to this chat">
      {links.map(({ tool, name, url }) => (
        <li key={url}>
          {tool === 'github' ? <GithubLogo /> : <NotionLogo />}
          <span className="sr-only">{tool === 'github' ? 'GitHub' : 'Notion'}</span>
          <span className="truncate" title={name}>
            {name}
          </span>
          <IconButton
            label={'Stop using ' + name}
            onClick={() => {
              s.attachments = s.attachments?.filter((item) => item.kind !== 'link' || item.url !== url)
              s.unlinked = { ...s.unlinked, [url]: Date.now() }
              store.save()
              inputFocus()
            }}
          >
            <X size={13} />
          </IconButton>
        </li>
      ))}
    </ul>
  )
}

export function useAttachments(store: ComposerStore) {
  const s = store.session
  const [busy, setBusy] = useState(false)
  // An export with several conversations waits here for one to be chosen.
  const [chats, setChats] = useState<Chat[] | null>(null)
  const running = useRef(false)
  function add(item: Attachment, data?: string) {
    if (s !== store.session && !store.db.sessions.includes(s)) return
    const problem = tooMuch([...(s.attachments || []), ...(s.context.files || []), item])
    if (problem) throw Error(problem)
    if (data) {
      s.images ??= {}
      s.images[item.id] = data
    }
    s.attachments = [...(s.attachments || []), item]
    s.updated = Date.now()
    store.save(s)
  }
  function remove(id: string) {
    s.attachments = s.attachments?.filter((item) => item.id !== id)
    pruneImages(s)
    store.save(s)
    inputFocus()
  }
  async function attach(count: number, read: () => Promise<{ item: Attachment; data?: string }[]>) {
    if (!count || running.current) return
    running.current = true
    setBusy(true)
    try {
      for (const { item, data } of await read()) add(item, data)
      if (store.session === s && !store.directory) inputFocus()
      return true
    } catch (e) {
      store.toast((e as Error).message)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const upload = (files: File[]) =>
    attach(files.length, async () => {
      const ready = []
      for (const file of files) {
        const found = await readChats(file)
        if (found?.length === 1) ready.push(chatItem(found[0]))
        else if (found) setChats(found)
        else ready.push(await readFile(file))
      }
      return ready
    })
  function chatItem(chat: Chat) {
    const item = chatAttachment(chat)
    if (item.count < chat.messages.length)
      store.toast(
        'That conversation is very long, so only its last ' + item.count + ' messages were added.',
      )
    return { item }
  }
  /** Returns true when the text was taken as a file and must not also land in the message. */
  function paste(text: string) {
    const kind = pasteKind(text)
    if (kind === 'chat')
      store.toast('Tandem can’t open chat links. Copy the conversation and paste it here instead.')
    if (kind === 'file') {
      const chat = pastedChat(text)
      if (chat) {
        void attach(1, async () => [chatItem(chat)])
        return true
      }
      void attach(1, async () => [{ item: textAttachment('Pasted text.txt', text) }])
      return true
    }
    // Reading a link needs an account. It stays in the message until its file is attached.
    if ((kind === 'github' || kind === 'drive') && !store.signedOut)
      void attach(1, async () => [await readLink(kind, text.trim())]).then((done) => {
        if (done && store.session === s) store.input(s.input.replace(text.trim(), '').trim())
      })
    return false
  }
  const chooseChat = (chat: Chat) => {
    setChats(null)
    void attach(1, async () => [chatItem(chat)])
  }
  return { busy, upload, paste, remove, add, chats, setChats, chooseChat }
}

function PreviousFiles({ store, choose }: Props & { choose: (s: Session, item: Attachment) => void }) {
  const [query, setQuery] = useState('')
  // The file about to be deleted, until that is confirmed.
  const [asking, setAsking] = useState('')
  const rows = savedFiles([...(store.openSessions ?? store.db.sessions), ...store.db.files])
    .map((copies) => ({ s: copies[0].session, item: copies[0].item, copies }))
    .filter(({ s, item }) => (item.name + ' ' + s.title).toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="previous-files">
      <input
        type="search"
        placeholder="Search files and sessions"
        aria-label="Search files and sessions"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!rows.length && <p>{query ? 'No matches' : 'Photos and files you add will appear here.'}</p>}
      {rows.slice(0, 80).map(({ s, item, copies }) => (
        <div className="previous-file" key={s.id + item.id}>
          {asking === item.id ? (
            <>
              <span className="ask">
                {copies.every((f) => f.session.guest) ? 'Delete it from your messages?' : 'Delete it everywhere?'}
              </span>
              <button className="confirm" autoFocus onClick={() => setAsking('')}>
                Cancel
              </button>
              <button
                className="confirm danger-text"
                onClick={() => {
                  setAsking('')
                  void store.deleteFile?.(copies)
                }}
              >
                Delete
              </button>
            </>
          ) : (
            <>
              <button onClick={() => choose(s, item)} title={s.title}>
                <FileInfo session={s} item={item} />
              </button>
              {store.deleteFile && copies.some((f) => canDelete(f, store.db.user || '')) && (
                <button
                  className="drop"
                  aria-label={'Delete ' + item.name}
                  onClick={() => setAsking(item.id)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function ChatChoices({ chats, choose }: { chats: Chat[]; choose: (chat: Chat) => void }) {
  const [query, setQuery] = useState('')
  const rows = chats.filter((chat) => chatTitle(chat).toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="previous-files">
      <input
        type="search"
        placeholder="Search conversations"
        aria-label="Search conversations"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!rows.length && <p>No matches</p>}
      {rows.slice(0, 80).map((chat, i) => (
        <button key={i} onClick={() => choose(chat)}>
          <span className="item-symbol">
            <MessagesSquare />
          </span>
          <span className="file-info">
            <span className="truncate">{chatTitle(chat)}</span>
            <small>{chat.messages.length} messages</small>
          </span>
        </button>
      ))}
    </div>
  )
}

export function AttachmentMenu({
  store,
  uploads,
}: Props & { uploads: ReturnType<typeof useAttachments> }) {
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [shown, setPanel] = useState<Panel | null>(null),
    [error, setError] = useState('')
  const panel: Panel | null = uploads.chats ? 'chats' : shown
  const id = useId()
  const active = panel !== null
  const { tools } = useTools(active)
  // On an empty chat the box is mid-screen, so the menu opens under it and leaves the greeting.
  useAnchor(popup, trigger, active, true, !store.session.messages.length)
  const close = () => {
    setPanel(null)
    uploads.setChats(null)
  }
  function done() {
    close()
    requestAnimationFrame(inputFocus)
  }
  function select(next: Panel) {
    setError('')
    setPanel(next)
  }
  function pick() {
    close()
    fileInput.current?.click()
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== 'u' ||
        e.altKey ||
        e.shiftKey ||
        e.repeat ||
        e.defaultPrevented ||
        e.isComposing
      )
        return
      if (
        !trigger.current?.offsetWidth ||
        store.session.guest?.role === 'view' ||
        store.modal ||
        store.directory ||
        store.picker !== null ||
        trigger.current.closest('[inert]') ||
        document.querySelector('dialog[open],[role="menu"]:not(.attach-options)')
      )
        return
      e.preventDefault()
      pick()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [store])
  useLayoutEffect(() => {
    const el = popup.current
    if (!el || !panel) return
    el.scrollTop = 0
    el.querySelector<HTMLElement>('[role="menuitem"],input')?.focus({ preventScroll: true })
  }, [panel])
  useEffect(() => {
    const hide = () => close()
    window.addEventListener('hashchange', hide)
    if (store.directory || store.modal) hide()
    return () => window.removeEventListener('hashchange', hide)
  }, [store.directory, store.modal])
  const tool = linkTools.find((t) => t.id === panel)
  function option(label: string, icon: ReactNode, action: () => void, hint: string, upload = false) {
    return (
      <button role="menuitem" onClick={action} tabIndex={-1} aria-label={label}>
        {icon}
        <span>{label}</span>
        <small className="truncate">{hint}</small>
        {upload && <kbd>{osKey}U</kbd>}
      </button>
    )
  }
  return (
    <>
      <input
        hidden
        ref={fileInput}
        type="file"
        multiple
        accept={fileTypes + ',' + documentTypes + ',' + textTypes + ',.zip'}
        aria-label="Upload photos and files"
        onChange={(e) => {
          void uploads.upload(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="iconbtn add"
        title="Add attachments"
        aria-label="Add attachments"
        aria-haspopup={store.signedOut ? undefined : 'menu'}
        aria-controls={store.signedOut ? undefined : id}
        aria-expanded={store.signedOut ? undefined : active}
        disabled={store.session.guest?.role === 'view'}
        ref={trigger}
        popoverTarget={store.signedOut ? undefined : id}
        onClick={(e) => {
          e.preventDefault()
          if (active) close()
          // Files in sessions and links need an account, so a visitor goes straight to their device.
          else if (store.signedOut) pick()
          else {
            store.picker = null
            store.pendingMention = undefined
            store.refresh()
            select('actions')
          }
        }}
      >
        {uploads.busy ? <LoaderCircle className="file-busy" size={18} /> : <Plus size={19} />}
      </button>
      {panel && (
        <div
          id={id}
          className={'attachment-flyout panel-' + panel}
          ref={popup}
          popover="auto"
          onToggle={(e) => {
            if (e.newState === 'closed') close()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              if (panel === 'actions' || panel === 'chats') {
                close()
                trigger.current?.focus()
              } else select('actions')
            }
            if (e.key === 'Tab' && panel === 'actions') {
              e.preventDefault()
              done()
            }
          }}
        >
          {panel === 'actions' ? (
            <div
              className="attach-options"
              role="menu"
              aria-label="Attachments"
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
                e.preventDefault()
                const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
                const next =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? buttons.length - 1
                      : (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
                buttons[next].focus()
              }}
            >
              {option('Add photos & files', <Paperclip />, pick, 'Upload from this device', true)}
              {option(
                'Add from workspace',
                <FolderOpen className="workspace-icon" />,
                () => select('workspace'),
                'Files from your sessions',
              )}
              {linkTools.map((t) => (
                <Fragment key={t.id}>
                  {option(t.name, t.logo, () => select(t.id), tools?.[t.id] ? t.use : t.hint)}
                </Fragment>
              ))}
              {tools?.notion &&
                option('Notion', <NotionLogo />, () => select('notion'), 'Read and save pages')}
            </div>
          ) : (
            <>
              <header>
                {!uploads.chats && (
                  <IconButton label="Back to attachments" onClick={() => select('actions')}>
                    <ArrowLeft size={17} />
                  </IconButton>
                )}
                <b>
                  {uploads.chats
                    ? 'Choose a conversation'
                    : (tool?.name ?? (panel === 'notion' ? 'Notion' : 'Add from workspace'))}
                </b>
                <IconButton label="Close attachments" onClick={done}>
                  <X size={16} />
                </IconButton>
              </header>
              {uploads.chats ? (
                <ChatChoices chats={uploads.chats} choose={uploads.chooseChat} />
              ) : panel === 'workspace' ? (
                <PreviousFiles
                  store={store}
                  choose={async (s, item) => {
                    try {
                      const data =
                        item.kind === 'image' ? await portable(imageSource(s, item.id)) : undefined
                      uploads.add(
                        {
                          ...item,
                          id: crypto.randomUUID().replaceAll('-', '').slice(0, 16),
                          ...((item.kind === 'image' || item.kind === 'link') && {
                            from: item.from || item.id,
                          }),
                        },
                        data,
                      )
                      done()
                    } catch (e) {
                      setError((e as Error).message)
                    }
                  }}
                />
              ) : (
                <>
                  <ToolFiles key={panel} tool={panel as ToolId} add={uploads.add} done={done} />
                  {/* Only where this site can't connect the tool. A pasted link works in the message box too. */}
                  {tool && tools && !tools[tool.id] && (
                    <LinkImport key={tool.id} tool={tool} add={uploads.add} done={done} />
                  )}
                </>
              )}
              {error && (
                <p className="attachment-error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
