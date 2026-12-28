import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FileText, FolderGit2, LoaderCircle, Search, Settings2 } from 'lucide-react'
import type { Attachment } from '../../core/types.ts'
import {
  connectTool,
  knownItems,
  openItem,
  pickFromDrive,
  readTools,
  toolItems,
  toolNames,
  type Item,
  type ToolId,
  type Tools,
} from '../tools.ts'
import { Button } from './ui/button'

let known: Tools | undefined
/** Which tools this site can connect, and which are. `reload` asks again. */
export function useTools(active = true) {
  // The last answer is shown while a new one loads, so a menu doesn't change under the pointer.
  const [tools, setTools] = useState(known)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!active) return
    let live = true
    readTools().then(
      (next) => {
        known = next
        if (live) setTools(next)
      },
      () => live && setTools((old) => old ?? {}),
    )
    return () => {
      live = false
    }
  }, [active, turn])
  return { tools, reload: () => setTurn((n) => n + 1) }
}

/** Runs one task at a time, says why it failed, and stops it when the screen closes. */
export function useTask() {
  const task = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => task.current?.abort(), [])
  async function run(name: string, work: (signal: AbortSignal) => Promise<void>) {
    if (task.current) return
    const controller = (task.current = new AbortController())
    setBusy(name)
    setError('')
    try {
      await work(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message)
    } finally {
      task.current = null
      if (!controller.signal.aborted) setBusy('')
    }
  }
  return { busy, error, run }
}

export function ConnectButton({ tool, done }: { tool: ToolId; done: () => void }) {
  const { busy, error, run } = useTask()
  return (
    <>
      <Button
        variant="outline"
        disabled={!!busy}
        aria-label={'Connect ' + toolNames[tool]}
        onClick={() =>
          void run('connect', async (signal) => {
            await connectTool(tool, signal)
            done()
          })
        }
      >
        {busy ? 'Connecting…' : 'Connect'}
      </Button>
      {error && (
        <p className="tool-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

/** Search a linked account and choose one thing. `inside` looks through one repository. */
export function ToolSearch({
  tool,
  inside,
  busy,
  label,
  choose,
  empty,
}: {
  tool: ToolId
  inside?: string
  busy: string
  label: string
  choose: (item: Item) => void
  empty: ReactNode
}) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  // GitHub's whole list arrives once and is filtered here. Notion searches its own pages.
  const local = tool === 'github'
  const sent = local ? '' : query.trim()
  const [items, setItems] = useState(() => knownItems(tool, sent, inside))
  useEffect(() => {
    let controller = new AbortController()
    const read = () => {
      controller.abort()
      const { signal } = (controller = new AbortController())
      toolItems(tool, sent, inside, signal).then(
        (next) => {
          if (signal.aborted) return
          setItems(next)
          setError('')
        },
        (e) => signal.aborted || setError(e.message),
      )
    }
    const wait = setTimeout(read, sent ? 300 : 0)
    // Coming back from choosing repositories on GitHub shows the new ones.
    window.addEventListener('focus', read)
    return () => {
      clearTimeout(wait)
      window.removeEventListener('focus', read)
      controller.abort()
    }
  }, [tool, inside, sent])
  const words = query.trim().toLowerCase()
  const shown = local
    ? items?.filter(({ name, hint }) => ((hint ? hint + '/' : '') + name).toLowerCase().includes(words))
    : items
  if (!error && items && !items.length && (local || !sent))
    return <div className="tool-files">{empty}</div>
  const Icon = local && !inside ? FolderGit2 : FileText
  return (
    <div className="tool-files">
      <label>
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          placeholder={label}
          aria-label={label}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : !shown ? (
        <p role="status">Loading…</p>
      ) : (
        !shown.length && <p>No matches</p>
      )}
      {!error && !!shown?.length && (
        <div className="tool-rows">
          {shown.slice(0, 100).map((item) => (
            <button key={item.id} title={item.id} disabled={!!busy} onClick={() => choose(item)}>
              {busy === item.id ? <LoaderCircle size={16} className="file-busy" /> : <Icon size={16} />}
              <span className="truncate">{item.name}</span>
              {item.hint && <small className="truncate">{item.hint}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Choosing from a linked tool, in the message box's + menu. */
export function ToolFiles({
  tool,
  repo,
  setRepo,
  add,
  done,
}: {
  tool: ToolId
  repo: string
  setRepo: (repo: string) => void
  add: (item: Attachment, data?: string) => void
  done: () => void
}) {
  const { tools, reload } = useTools()
  const { busy, error, run } = useTask()
  const state = tools?.[tool]
  if (!state) return null
  const problem = error && (
    <p className="attachment-error" role="alert">
      {error}
    </p>
  )
  if (tool === 'drive')
    return (
      <div className="tool-connect">
        <Button
          disabled={!!busy}
          onClick={() =>
            void run('drive', async (signal) => {
              const files = await pickFromDrive(signal)
              if (signal.aborted) return
              for (const { item, data } of files) add(item, data)
              done()
            })
          }
        >
          {busy ? 'Waiting for Google…' : 'Choose from Drive'}
        </Button>
        {problem}
      </div>
    )
  if (!state.connected)
    return (
      <div className="tool-connect">
        <ConnectButton tool={tool} done={reload} />
      </div>
    )
  const manage = !repo && state.manage && (
    <a className="tool-manage" href={state.manage} target="_blank" rel="noreferrer">
      <Settings2 size={16} />
      Choose repositories
    </a>
  )
  return (
    <>
      <ToolSearch
        key={repo}
        tool={tool}
        inside={repo || undefined}
        busy={busy}
        label={tool === 'notion' ? 'Search pages' : repo ? 'Search files' : 'Search repositories'}
        empty={
          <p>
            {tool === 'notion'
              ? 'No pages shared with Tandem.'
              : repo
                ? 'No files Tandem can read.'
                : 'Tandem can’t read any repositories yet.'}
          </p>
        }
        choose={(item) => {
          if (tool === 'github' && !repo) return setRepo(item.id)
          void run(item.id, async (signal) => {
            const { item: file, data } = await openItem(tool, item.id, signal)
            if (signal.aborted) return
            add(file, data)
            done()
          })
        }}
      />
      {problem}
      {manage}
    </>
  )
}
