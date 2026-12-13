import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { StateField } from '@codemirror/state'
import { EditorView, keymap, Decoration, WidgetType, type DecorationSet } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import type { Session } from '../../core/types.ts'
import { imageSource } from '../../core/images.ts'
import { encodeImage, fileTypes } from '../images.ts'
import { format, insertImage } from '../format.ts'
import { DraftToolbar } from './DraftToolbar'

// Show a real image in place of its Markdown line. Clicking it reveals the
// selected source so the author can edit its description or delete the image.
class InlineImage extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
  ) {
    super()
  }
  eq(other: InlineImage) {
    return other.src === this.src && other.alt === this.alt
  }
  toDOM(view: EditorView) {
    const button = document.createElement('button')
    button.type = 'button'
    button.title = 'Edit image Markdown'
    button.className = 'image-block'
    const img = document.createElement('img')
    img.src = this.src
    img.alt = this.alt
    img.className = 'draft-image'
    img.onload = () => view.requestMeasure()
    button.appendChild(img)
    button.onclick = () => {
      const line = view.state.doc.lineAt(view.posAtDOM(button))
      view.dispatch({ selection: { anchor: line.from, head: line.to } })
      view.focus()
    }
    return button
  }
}

function attachments(session: Session) {
  return StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(value, tr) {
      if (!tr.docChanged && !tr.selection && !tr.reconfigured) return value
      if (!session.images) return Decoration.none
      const sel = tr.newSelection.main
      const ranges = []
      const text = tr.newDoc.toString()
      for (const match of text.matchAll(/^!\[([^\]\n]*)\]\(images\/([a-f0-9]{16})\)$/gm)) {
        const from = match.index
        const to = from + match[0].length
        if (sel.from <= to && sel.to >= from) continue
        const src = imageSource(session, match[2])
        if (src)
          ranges.push(
            Decoration.replace({ widget: new InlineImage(src, match[1]), block: true }).range(from, to),
          )
      }
      return Decoration.set(ranges)
    },
    provide: (field) => EditorView.decorations.from(field),
  })
}

type Props = {
  text: string
  session: Session
  onChange: (text: string) => void
  toolbar: RefObject<HTMLDivElement | null>
  hasCover: boolean
  busy: boolean
  setBusy: (value: boolean) => void
  notify: (message: string) => void
}
export default function CodeEditor({
  text,
  session,
  onChange,
  toolbar,
  hasCover,
  busy,
  setBusy,
  notify,
}: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [editor, setEditor] = useState<EditorView>()
  const picker = useRef<HTMLInputElement>(null)
  const asCover = useRef(false)
  const pending = useRef<number | null>(null)
  const live = useRef(false)

  async function upload(
    view: EditorView,
    file: File,
    cover = false,
    at = view.state.selection.main.head,
  ) {
    if (pending.current !== null) return
    pending.current = at
    setBusy(true)
    try {
      const data = await encodeImage(file)
      if (!live.current || session.workingDraft === undefined) return
      const id = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      session.images ??= {}
      session.images[id] = data
      if (cover) {
        session.draftCover = id
        onChange(view.state.doc.toString())
        host.current?.closest('#doc-body')?.scrollTo(0, 0)
      } else {
        view.dispatch(insertImage(view.state, id, file.name, pending.current))
        view.focus()
      }
    } catch (error) {
      if (live.current) notify((error as Error).message)
    } finally {
      pending.current = null
      if (live.current) setBusy(false)
    }
  }

  useEffect(() => {
    live.current = true
    const view = new EditorView({
      parent: host.current!,
      doc: text,
      extensions: [
        markdown(),
        history(),
        attachments(session),
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          paste(event, view) {
            const file = event.clipboardData?.files[0]
            if (!file?.type.startsWith('image/')) return false
            event.preventDefault()
            void upload(view, file)
            return true
          },
          drop(event, view) {
            const file = event.dataTransfer?.files[0]
            if (!file) return false
            event.preventDefault()
            const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
            void upload(view, file, false, pos ?? undefined)
            return true
          },
        }),
        keymap.of([
          {
            key: 'Mod-b',
            run: (v) => {
              v.dispatch(format(v.state, 'bold'))
              return true
            },
          },
          {
            key: 'Mod-i',
            run: (v) => {
              v.dispatch(format(v.state, 'italic'))
              return true
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.contentAttributes.of({ 'aria-label': 'Draft', spellcheck: 'true' }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          if (pending.current !== null) pending.current = update.changes.mapPos(pending.current)
          onChange(update.state.doc.toString())
        }),
      ],
    })
    setEditor(view)
    view.dispatch({ selection: { anchor: session.versions.length ? 0 : text.length } })
    view.focus()
    return () => {
      live.current = false
      if (pending.current !== null) setBusy(false)
      view.destroy()
    }
  }, [])
  useEffect(() => {
    if (editor && editor.state.doc.toString() !== text)
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } })
  }, [text, editor])
  return (
    <>
      {editor &&
        toolbar.current &&
        createPortal(
          <DraftToolbar
            view={editor}
            hasCover={hasCover}
            busy={busy}
            choose={(cover) => {
              asCover.current = cover
              picker.current?.click()
            }}
          />,
          toolbar.current,
        )}
      <input
        hidden
        type="file"
        accept={fileTypes}
        ref={picker}
        aria-label="Choose image"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (editor && file) void upload(editor, file, asCover.current)
        }}
      />
      <div ref={host} />
    </>
  )
}
