import { useEffect, useLayoutEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import {
  Sparkles,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  History,
  Pencil,
  X,
  Eye,
  FilePenLine,
} from 'lucide-react'
import { commitDraft, beginEdit, synthesisState } from '../editor.ts'
import { SynthesisAction } from './SynthesisAction'
import { download, type Store } from '../store.ts'
import { Markdown } from './Transcript'
import { Button, IconButton } from './ui/button'
const CodeEditor = lazy(() => import('./CodeEditor'))
export function DraftPanel({ store }: { store: Store }) {
  const s = store.session,
    v = s.versions.at(-1),
    working = s.workingDraft,
    writing = working !== undefined,
    generating = store.active?.draft,
    state = useMemo(() => synthesisState(s), [s, s.messages.length, s.context, v, writing])
  const [preview, setPreview] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const documentText = useRef<HTMLDivElement>(null)
  const appendedAt = useRef<number | null>(null)
  function combine(rebuild = false) {
    // The existing Markdown blocks stay in place when we append takeaways.
    appendedAt.current = rebuild ? 0 : (documentText.current?.childElementCount ?? 0)
    store.compile(rebuild)
    const next = s.versions.at(-1)
    if (v === next) appendedAt.current = null
    else if (!rebuild && v && !next?.text.startsWith(v.text)) appendedAt.current = -1
  }
  useLayoutEffect(() => {
    const index = appendedAt.current
    if (index === null) return
    appendedAt.current = null
    const firstNewBlock =
      index < 0 ? documentText.current?.lastElementChild : documentText.current?.children[index]
    if (index && firstNewBlock) firstNewBlock.scrollIntoView({ block: 'start' })
    else body.current?.scrollTo(0, 0)
  }, [v])
  function edit() {
    beginEdit(s)
    setPreview(false)
    store.save()
  }
  function end(save: boolean) {
    if (save && !commitDraft(s)) return
    delete s.workingDraft
    delete s.draftBase
    store.save()
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        writing &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 's' &&
        !store.modal &&
        !store.directory &&
        store.right
      ) {
        e.preventDefault()
        end(true)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  const tools = (
    <>
      <IconButton
        label={store.expanded ? 'Exit full view' : 'Full view'}
        className="expand"
        onClick={() => {
          store.expanded = !store.expanded
          store.refresh()
        }}
      >
        {store.expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
      </IconButton>
      <IconButton label="Close synthesis" onClick={() => store.toggle('right')}>
        <X size={19} />
      </IconButton>
    </>
  )
  const cover = s.cover && <img className="cover" src="/assets/roam.webp" alt="Alpine lake at sunset" />
  return (
    <>
      {writing ? (
        <header className="toolbar draft-bar">
          <div className="draft-title">
            <Sparkles size={18} className="accent" />
            <h2>Synthesis</h2>
          </div>
          <div className="view-switch">
            <button aria-pressed={!preview} onClick={() => setPreview(false)}>
              <Pencil size={15} />
              Edit
            </button>
            <button aria-pressed={preview} onClick={() => setPreview(true)}>
              <Eye size={15} />
              Preview
            </button>
          </div>
          <div className="draft-actions">{tools}</div>
        </header>
      ) : (
        <header className="toolbar dochead">
          <h2>
            <Sparkles size={18} className="accent" />
            Synthesis
          </h2>
          {v && (
            <button className="version" onClick={() => store.show('history')}>
              v{v.number}
            </button>
          )}
          <span className="spacer" />
          {v && (
            <IconButton label="Version history" onClick={() => store.show('history')}>
              <History size={17} />
            </IconButton>
          )}
          {tools}
        </header>
      )}
      <div id="doc-body" ref={body} tabIndex={0}>
        {writing ? (
          <div className="paper">
            {cover}
            <div hidden={preview}>
              <Suspense fallback={<p>Opening editor…</p>}>
                <CodeEditor
                  text={working}
                  onChange={(text) => {
                    s.workingDraft = text
                    store.save(s)
                  }}
                />
              </Suspense>
            </div>
            {preview && (
              <div className="prose document" aria-label="Synthesis preview">
                <Markdown text={working} />
              </div>
            )}
          </div>
        ) : generating !== undefined ? (
          <div className="paper prose document">
            <p role="status">Writing draft…</p>
            <Markdown text={generating} />
          </div>
        ) : v ? (
          <div className="paper">
            {cover}
            <div className="doc-title">
              <small>{v.tag}</small>
              <IconButton label="Edit synthesis" onClick={edit}>
                <Pencil size={17} />
              </IconButton>
            </div>
            <div className="document prose" ref={documentText}>
              <Markdown text={v.text} />
            </div>
          </div>
        ) : (
          <div className="blank-doc">
            <span>
              <FilePenLine size={26} />
            </span>
            <h3>Your shared draft</h3>
            {state === 'create' && <p>Use the conversation or write your own draft.</p>}
            <Button variant="ghost" onClick={edit}>
              <Pencil size={15} />
              Start writing
            </Button>
          </div>
        )}
      </div>
      {writing ? (
        <footer className="draft-foot">
          <div className="draft-details">{working.trim().split(/\s+/).filter(Boolean).length} words</div>
          <Button variant="ghost" onClick={() => end(false)}>
            Cancel
          </Button>
          <Button disabled={!working.trim()} onClick={() => end(true)}>
            Save changes
          </Button>
        </footer>
      ) : state !== 'empty' && state !== 'editing' ? (
        <footer className="doc-foot">
          <div className="doc-buttons">
            {generating !== undefined ? (
              <Button onClick={store.stop}>Stop writing</Button>
            ) : (
              <SynthesisAction store={store} state={state} combine={combine} />
            )}
            {v && (
              <>
                <IconButton
                  label="Copy synthesis"
                  className="bordered"
                  onClick={() => void navigator.clipboard.writeText(v.text).then(() => store.toast('Copied'))}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  label="Download Markdown"
                  className="bordered"
                  onClick={() => download(v.text, s.title + '.md')}
                >
                  <Download size={16} />
                </IconButton>
              </>
            )}
          </div>
        </footer>
      ) : null}
    </>
  )
}
