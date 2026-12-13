import {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  useId,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  ArrowLeft,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardPaste,
  FileInput,
  FileText,
  FolderOpen,
  Link2,
  Paperclip,
  Plus,
  X,
  LoaderCircle,
} from 'lucide-react'
import type { Attachment, Session } from '../../core/types.ts'
import {
  chartData,
  linkAttachment,
  textAttachment,
  textTypes,
  maxAttachments,
  readAttachment,
} from '../../core/attachments.ts'
import { imageSource, pruneImages } from '../../core/images.ts'
import { encodeImage, fileTypes, portable } from '../images.ts'
import type { Store } from '../store.ts'
import { IconButton } from './ui/button'
import './attachments.css'

const osKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const inputFocus = () => document.getElementById('input')?.focus({ preventScroll: true })
type Props = { store: Store }
type Panel = 'actions' | 'link' | 'paste' | 'chat' | 'workspace' | 'chart'

// A native, non-modal popover escapes the scroll containers of the panels.
// Align with the entire composer, even when the text or attachments wrap.
function useAnchor(
  ref: RefObject<HTMLDivElement | null>,
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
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
      const flip = above < 155 && below > above
      const available = flip ? below : above
      const style = popup!.style
      style.maxWidth = Math.max(0, width - 24) + 'px'
      style.left = Math.max(left + 12, Math.min(box.left, left + width - popup!.offsetWidth - 12)) + 'px'
      style.top = flip ? box.bottom + 8 + 'px' : 'auto'
      style.bottom = flip ? 'auto' : window.innerHeight - box.top + 8 + 'px'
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
  }, [ref, anchor, open])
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
function FilePreview({ item, session }: { item: Attachment; session: Session }) {
  if (item.kind === 'chart') return <Chart text={item.text} />
  if (item.kind === 'image') return <img alt={item.name} src={imageSource(session, item.id)} />
  if (item.kind === 'link')
    return /^https?:\/\//i.test(item.url) ? (
      <a href={item.url} target="_blank" rel="noreferrer">
        {item.url}
      </a>
    ) : null
  return <pre>{item.text}</pre>
}
function FileInfo({ item, session }: { item: Attachment; session: Session }) {
  const icon =
    item.kind === 'chart' ? <ChartNoAxesColumn /> : item.kind === 'link' ? <Link2 /> : <FileText />
  const meta =
    item.kind === 'chart'
      ? 'Chart'
      : item.kind === 'link'
        ? 'Link'
        : item.kind === 'image'
          ? 'Photo'
          : item.name.split('.').at(-1)?.toUpperCase()
  return (
    <>
      {item.kind === 'image' ? (
        <img alt="" src={imageSource(session, item.id)} />
      ) : (
        <span className={'item-symbol ' + item.kind}>{icon}</span>
      )}
      <span className="file-info">
        <span className="truncate">{item.name}</span>
        <small>{meta}</small>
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
  items,
  session,
  remove,
}: {
  items?: Attachment[]
  session: Session
  remove?: (id: string) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  const count = items?.length || 0
  const previous = useRef(count)
  useLayoutEffect(() => {
    if (remove && count > previous.current && list.current)
      list.current.scrollLeft = list.current.scrollWidth
    previous.current = count
  }, [count, remove])
  if (!items?.length) return null
  return (
    <div ref={list} className="attachment-list">
      {items.map((item) => (
        <Chip
          key={item.id}
          item={item}
          session={session}
          remove={remove ? () => remove(item.id) : undefined}
        />
      ))}
    </div>
  )
}

export function useAttachments(store: Store) {
  const s = store.session
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  function add(item: Attachment, data?: string) {
    if (!store.db.sessions.includes(s)) return
    if ((s.attachments?.length || 0) >= maxAttachments)
      throw Error('Attach up to ' + maxAttachments + ' items per message.')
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
  async function upload(files: File[], chart = false) {
    if (!files.length || running.current) return
    if (files.length + (s.attachments?.length || 0) > maxAttachments)
      return store.toast('Attach up to ' + maxAttachments + ' items per message.')
    running.current = true
    setBusy(true)
    try {
      const ready = []
      for (const file of files) ready.push(await readAttachment(file, chart, encodeImage))
      for (const { item, data } of ready) add(item, data)
      if (store.session === s && !store.directory) inputFocus()
    } catch (e) {
      store.toast((e as Error).message)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, upload, remove, add }
}

function ChatImport({ store, dismiss }: Props & { dismiss: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => store.importChat(false, host.current!, dismiss), [store])
  return <div className="importer inline-import" ref={host} />
}

function PreviousFiles({ store, choose }: Props & { choose: (s: Session, item: Attachment) => void }) {
  const [query, setQuery] = useState('')
  const rows = store.db.sessions.flatMap((s) => {
    const used = new Set<string>()
    const result: { s: Session; item: Attachment }[] = []
    const push = (item: Attachment) => {
      if (used.has(item.id)) return
      used.add(item.id)
      if ((item.name + ' ' + s.title).toLowerCase().includes(query.toLowerCase()))
        result.push({ s, item })
    }
    for (const message of [...s.messages].reverse()) message.attachments?.forEach(push)
    for (const id of Object.keys(s.images || {})) {
      if (!s.attachments?.some((a) => a.id === id))
        push({ kind: 'image', id, name: s.title + ' · Image' })
    }
    return result
  })
  return (
    <div className="previous-files">
      <input
        type="search"
        placeholder="Search files and sessions"
        aria-label="Search files and sessions"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!rows.length && (
        <p>{query ? 'No matches' : 'Photos and files from your sessions will appear here.'}</p>
      )}
      {rows.slice(0, 80).map(({ s, item }) => (
        <button key={s.id + item.id} onClick={() => choose(s, item)} title={s.title}>
          <FileInfo session={s} item={item} />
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
  const fileInput = useRef<HTMLInputElement>(null),
    chartInput = useRef<HTMLInputElement>(null)
  const [panel, setPanel] = useState<Panel | null>(null),
    [error, setError] = useState('')
  const id = useId()
  const active = panel !== null
  useAnchor(popup, trigger, active)
  const close = () => setPanel(null)
  function done() {
    close()
    requestAnimationFrame(inputFocus)
  }
  function select(next: Panel) {
    setError('')
    setPanel(next)
  }
  function pick(chart = false) {
    close()
    const field = chart ? chartInput : fileInput
    field.current?.click()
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
        store.modal ||
        store.directory ||
        store.picker !== null ||
        !location.hash ||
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
    if (panel !== 'chat')
      el.querySelector<HTMLElement>('[role="menuitem"],input,textarea')?.focus({ preventScroll: true })
  }, [panel])
  useEffect(() => {
    const hide = () => close()
    window.addEventListener('hashchange', hide)
    if (store.directory || store.modal) hide()
    return () => window.removeEventListener('hashchange', hide)
  }, [store.directory, store.modal])
  const title = {
    paste: 'Paste text',
    link: 'Add link',
    workspace: 'Add from workspace',
    chart: 'Import chart',
    actions: 'Attachments',
    chat: 'Import conversation',
  }
  function option(label: string, icon: ReactNode, action: () => void, hint?: string, upload = false) {
    return (
      <button role="menuitem" onClick={action} tabIndex={-1} aria-label={label}>
        {icon}
        <span>{label}</span>
        {hint && <small>{hint}</small>}
        {upload ? <kbd>{osKey}U</kbd> : <ChevronRight className="more" />}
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
        accept={fileTypes + ',' + textTypes}
        aria-label="Upload photos and files"
        onChange={(e) => {
          void uploads.upload(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      <input
        hidden
        ref={chartInput}
        type="file"
        accept=".csv,.tsv"
        aria-label="Upload chart data"
        onChange={(e) => {
          void uploads.upload(Array.from(e.target.files || []), true)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="iconbtn add"
        title="Add attachments"
        aria-label="Add attachments"
        aria-haspopup="menu"
        aria-controls={id}
        aria-expanded={active}
        ref={trigger}
        popoverTarget={id}
        onClick={(e) => {
          e.preventDefault()
          if (active) close()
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
              if (panel === 'actions') {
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
              {option('Add photos & files', <Paperclip />, () => pick(), undefined, true)}
              {option('Add from workspace', <FolderOpen />, () => select('workspace'))}
              <hr />
              {option('Add link', <Link2 />, () => select('link'), 'URL reference')}
              {option('Import chart', <ChartNoAxesColumn />, () => select('chart'), 'CSV or TSV')}
              {option('Paste text', <ClipboardPaste />, () => select('paste'), 'Notes or code')}
              {option('Import conversation', <FileInput />, () => select('chat'))}
            </div>
          ) : (
            <>
              <header>
                <IconButton label="Back to attachments" onClick={() => select('actions')}>
                  <ArrowLeft size={17} />
                </IconButton>
                <b>{title[panel]}</b>
                <IconButton label="Close attachments" onClick={done}>
                  <X size={16} />
                </IconButton>
              </header>
              {panel === 'chat' ? (
                <ChatImport store={store} dismiss={done} />
              ) : panel === 'workspace' ? (
                <PreviousFiles
                  store={store}
                  choose={async (s, item) => {
                    try {
                      const data =
                        item.kind === 'image' ? await portable(imageSource(s, item.id)) : undefined
                      uploads.add(
                        { ...item, id: crypto.randomUUID().replaceAll('-', '').slice(0, 16) },
                        data,
                      )
                      done()
                    } catch (e) {
                      setError((e as Error).message)
                    }
                  }}
                />
              ) : (
                <form
                  key={panel}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const value = String(new FormData(e.currentTarget).get('value') || '')
                    try {
                      uploads.add(
                        panel === 'link'
                          ? linkAttachment(value)
                          : textAttachment(
                              panel === 'chart' ? 'Chart.csv' : 'Pasted text.txt',
                              value,
                              panel === 'chart',
                            ),
                      )
                      done()
                    } catch (err) {
                      setError((err as Error).message)
                    }
                  }}
                >
                  {panel === 'link' ? (
                    <input
                      type="url"
                      required
                      aria-label="Web address"
                      name="value"
                      placeholder="https://…"
                      autoComplete="off"
                      maxLength={2048}
                    />
                  ) : (
                    <>
                      {panel === 'chart' && (
                        <button type="button" className="chart-upload" onClick={() => pick(true)}>
                          <Paperclip size={16} />
                          Choose CSV or TSV
                        </button>
                      )}
                      <textarea
                        rows={4}
                        aria-label={panel === 'chart' ? 'Chart data' : 'Text to attach'}
                        name="value"
                        required
                        placeholder={
                          panel === 'chart'
                            ? 'Or paste two columns\nMonth, Sales\nJan, 45\nFeb, 68'
                            : 'Paste notes or code…'
                        }
                      />
                    </>
                  )}
                  <footer>
                    {panel === 'link' && <small>Shares the URL only.</small>}
                    <button className="primary">Attach</button>
                  </footer>
                </form>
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
