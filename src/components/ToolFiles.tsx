import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import type { Attachment } from '../../core/types.ts'
import {
  connectTool,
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
  const [items, setItems] = useState<Item[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const wait = setTimeout(
      () => {
        toolItems(tool, query.trim(), inside, controller.signal).then(
          (next) => {
            setItems(next)
            setError('')
          },
          (e) => controller.signal.aborted || setError(e.message),
        )
      },
      query ? 300 : 0,
    )
    return () => {
      clearTimeout(wait)
      controller.abort()
    }
  }, [tool, inside, query])
  return (
    <div className="previous-files">
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {error ? (
        <p role="alert">{error}</p>
      ) : !items ? (
        <p role="status">Loading…</p>
      ) : (
        !items.length && (query ? <p>No matches</p> : empty)
      )}
      {!error &&
        items?.map((item) => (
          <button key={item.id} disabled={!!busy} onClick={() => choose(item)}>
            <span className="file-info">
              <span className="truncate">{item.name}</span>
              {item.hint && <small className="truncate">{item.hint}</small>}
            </span>
            {busy === item.id ? (
              <LoaderCircle size={16} className="file-busy" />
            ) : (
              tool === 'github' && !inside && <ChevronRight className="more" size={16} />
            )}
          </button>
        ))}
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
  const manage = state.manage && (
    <a className="tool-manage" href={state.manage} target="_blank" rel="noreferrer">
      Choose repositories ↗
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
                : 'Tandem can’t see any repositories yet.'}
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
      {!repo && manage}
    </>
  )
}
