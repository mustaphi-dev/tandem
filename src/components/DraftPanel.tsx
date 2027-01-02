import { useEffect, useLayoutEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import { ChevronDown, Copy, Maximize2, Minimize2, Pencil, X } from 'lucide-react'
import { coverSource, savedCover, withoutLayout } from '../../core/images.ts'
import { tidyMarkdown } from '../draft-markdown.ts'
import { commitDraft, beginEdit, discardDraft, synthesisState } from '../editor.ts'
import { Empty } from './Empty'
import { FormatPicker, SynthesisAction } from './SynthesisAction'
import { Disagreements, Review, useReview } from './Review'
import type { Store } from '../store.ts'
import { SynthesisExport } from './Publish'
import { AIBadge, Markdown } from './Transcript'
import { Button, IconButton } from './ui/button'
const CodeEditor = lazy(() => import('./CodeEditor'))
export function DraftPanel({ store }: { store: Store }) {
  const s = store.session,
    v = s.versions.at(-1),
    working = s.workingDraft,
    writing = working !== undefined,
    generating = store.run?.draft,
    state = useMemo(() => synthesisState(s), [s, s.messages.length, s.context, v, writing])
  const review = useReview(s)
  const [preview, setPreview] = useState(false)
  const toolbar = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const documentText = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const appendedAt = useRef<number | null>(null)
  function combine() {
    // The existing Markdown blocks stay in place when we append takeaways.
    appendedAt.current = documentText.current?.childElementCount ?? 0
    store.compile()
    const next = s.versions.at(-1)
    if (v === next) appendedAt.current = null
    else if (v && !next?.text.startsWith(v.text)) appendedAt.current = -1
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
    if (store.viewOnly()) return
    beginEdit(s)
    setPreview(false)
    store.save()
  }
  function end(save: boolean) {
    if (busy) return
    if (save && (store.viewOnly() || !commitDraft(s))) return
    if (!save) discardDraft(s)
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
        {store.expanded ? <Minimize2 /> : <Maximize2 />}
      </IconButton>
      <IconButton
        label="Close synthesis"
        className="close-doc"
        onClick={() => store.toggle('right')}
      >
        <X />
      </IconButton>
    </>
  )
  const image = writing ? (s.draftCover ?? savedCover(s)) : savedCover(s)
  const src = coverSource(s, image)
  const cover = src && (
    <div className="draft-cover">
      <img
        className="cover"
        src={src}
        alt={image === true ? 'Alpine lake at sunset' : 'Synthesis cover'}
      />
      {writing && !preview && (
        <IconButton
          label="Remove cover"
          disabled={busy}
          onClick={() => {
            if (store.viewOnly()) return
            s.draftCover = false
            store.save(s)
          }}
        >
          <X size={16} />
        </IconButton>
      )}
    </div>
  )
  return (
    <>
      {writing ? (
        <header className="doc-head">
          <h2>Synthesis</h2>
          <div className="view-switch">
            <button aria-pressed={!preview} onClick={() => setPreview(false)}>
              Edit
            </button>
            <button aria-pressed={preview} onClick={() => setPreview(true)}>
              Preview
            </button>
          </div>
          <span className="spacer" />
          <div ref={toolbar} hidden={preview} />
          {tools}
        </header>
      ) : (
        <header className="doc-head">
          <h2>Synthesis</h2>
          {v && (
            <button
              className="version"
              title="Version history"
              aria-label={'Version ' + v.number + ', version history'}
              onClick={() => store.show('history')}
            >
              v{v.number}
              <ChevronDown />
            </button>
          )}
          <span className="spacer" />
          {v && !s.proposal && generating === undefined && (
            <>
              {s.guest?.role !== 'view' && (
                <IconButton label="Edit synthesis" onClick={edit}>
                  <Pencil />
                </IconButton>
              )}
              <IconButton
                label="Copy synthesis"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(withoutLayout(v.text))
                    .then(() => store.toast('Copied'))
                }
              >
                <Copy />
              </IconButton>
              <SynthesisExport store={store} paper={paper} />
              <span className="divider" />
            </>
          )}
          {tools}
        </header>
      )}
      <div id="doc-body" ref={body} tabIndex={0}>
        {writing ? (
          <div className="paper">
            {cover}
            <Suspense fallback={<p>Opening editor…</p>}>
              <CodeEditor
                text={working}
                session={s}
                preview={preview}
                toolbar={toolbar}
                busy={busy}
                setBusy={setBusy}
                hasCover={!!src}
                notify={store.toast}
                onChange={(text) => {
                  if (s.guest?.role === 'view') return
                  s.workingDraft = text
                  store.save(s)
                }}
              />
            </Suspense>
          </div>
        ) : generating !== undefined ? (
          <div className="paper prose document">
            <p role="status">
              Writing draft… <AIBadge />
            </p>
            <Markdown text={generating} />
          </div>
        ) : s.proposal ? (
          <Review store={store} />
        ) : v ? (
          <div className="paper" ref={paper}>
            {cover}
            <div className="doc-title">
              <small>{v.tag}</small>
              {v.tag.startsWith('Synthesis') && <AIBadge />}
            </div>
            <Disagreements store={store} items={v.disagreements} />
            <div className="document prose" ref={documentText}>
              <Markdown text={tidyMarkdown(v.text)} session={s} />
            </div>
          </div>
        ) : (
          <div className="blank-doc">
            {s.guest?.role === 'view' ? (
              <p>You can view this session.</p>
            ) : (
              <Empty
                kind="hexagon"
                track={false}
                title={['You talk it through.', 'They write it up.']}
              >
                <p>
                  {state === 'create' && s.guest
                    ? s.guest.name + ' hasn’t saved a draft yet.'
                    : 'A synthesis turns this conversation into one document you can edit.'}
                </p>
                <Button variant="outline" onClick={edit}>
                  Write your own
                </Button>
              </Empty>
            )}
          </div>
        )}
      </div>
      {writing ? (
        <footer className="doc-foot">
          <FormatPicker store={store} />
          <div className="draft-details">
            {busy
              ? 'Adding image…'
              : working
                  .replace(/!\[[^\]\n]*\]\(images\/[a-f0-9]{16}\)/g, '')
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean).length + ' words'}
          </div>
          <Button variant="ghost" disabled={busy} onClick={() => end(false)}>
            Cancel
          </Button>
          <Button disabled={busy || !working.trim()} onClick={() => end(true)}>
            Save changes
          </Button>
        </footer>
      ) : s.proposal ? (
        <footer className="doc-foot">
          <div className="draft-details">
            {review.total} {review.total === 1 ? 'change' : 'changes'}
          </div>
          <Button
            variant="ghost"
            disabled={s.guest?.role === 'view'}
            onClick={() => store.decideAll(false)}
          >
            Reject all
          </Button>
          <Button disabled={s.guest?.role === 'view'} onClick={() => store.decideAll(true)}>
            Accept all
          </Button>
        </footer>
      ) : s.guest?.role !== 'view' && state !== 'editing' && state !== 'reviewing' ? (
        <footer className="doc-foot">
          <FormatPicker store={store} />
          {generating !== undefined ? (
            <div className="synthesis-action">
              <Button onClick={store.stop}>Stop writing</Button>
            </div>
          ) : (
            <SynthesisAction store={store} state={state} combine={combine} />
          )}
        </footer>
      ) : null}
    </>
  )
}
