import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { PartialBlock } from '@blocknote/core'
import { BlockNoteView } from '@blocknote/mantine'
import { SuggestionMenuController, useCreateBlockNote } from '@blocknote/react'
import { flip, offset, shift, size } from '@floating-ui/react'
import { PanelTop } from 'lucide-react'
import type { Session } from '../../core/types.ts'
import { imageSource, readLayout, withLayout } from '../../core/images.ts'
import { encodeImage, fileTypes } from '../images.ts'
import { displayMarkdown, markdownToHtml, storedMarkdown, tidyMarkdown } from '../draft-markdown.ts'
import '@blocknote/core/fonts/inter.css'
import '@blocknote/mantine/style.css'

// Menus have to leave the scrolling pane. Portaling them straight to the page
// drops BlockNote's theme, so in dark mode the document shows through.
const editorPortals = { default: null }

type Props = {
  text: string
  session: Session
  onChange: (text: string) => void
  toolbar: RefObject<HTMLDivElement | null>
  hasCover: boolean
  busy: boolean
  setBusy: (value: boolean) => void
  notify: (message: string) => void
  preview?: boolean
}

function dataUrlToBlob(dataUrl: string) {
  const [header, body] = dataUrl.split(',')
  const mime = /data:(.*?);/.exec(header)?.[1] || 'image/webp'
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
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
  preview = false,
}: Props) {
  const sessionRef = useRef(session)
  sessionRef.current = session
  const urls = useRef(new Map<string, string>())
  const blobs = useRef(new Map<string, string>())
  const emitted = useRef(text)
  const loading = useRef(true)
  const picker = useRef<HTMLInputElement>(null)
  const live = useRef(true)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useLayoutEffect(() => setSlot(toolbar.current), [toolbar])

  function resolve(id: string) {
    const src = imageSource(sessionRef.current, id)
    if (!src) return
    if (!src.startsWith('data:')) {
      urls.current.set(src, id)
      return src
    }
    let blob = blobs.current.get(id)
    if (!blob) {
      blob = URL.createObjectURL(dataUrlToBlob(src))
      blobs.current.set(id, blob)
    }
    urls.current.set(blob, id)
    return blob
  }

  const editor = useCreateBlockNote(
    {
      uploadFile: async (file) => {
        const current = sessionRef.current
        const data = await encodeImage(file)
        const id = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
        current.images ??= {}
        current.images[id] = data
        const src = resolve(id)
        if (!src) throw Error('Could not store that image.')
        return src
      },
    },
    [session.id],
  )

  // The editor's own Markdown leaves out where a picture stands and how wide it is. It writes one with a caption
  // as HTML, which the saved text doesn't keep, so the caption becomes a line under it.
  type Block = (typeof editor.document)[number]
  const placed = (blocks: Block[]): PartialBlock[] =>
    blocks.flatMap((block): PartialBlock[] => {
      const children = placed(block.children)
      if (block.type !== 'image') return [{ ...block, children } as PartialBlock]
      const { name, caption, textAlignment, previewWidth } = block.props
      const align = textAlignment === 'justify' ? 'left' : textAlignment
      const props = { ...block.props, caption: '', name: withLayout(name, { align, width: previewWidth }) }
      const picture: PartialBlock = { type: 'image', props, children }
      return caption ? [picture, { type: 'paragraph', content: caption }] : [picture]
    })
  const unplaced = (blocks: Block[]): Block[] =>
    blocks.map((block) => {
      const children = unplaced(block.children)
      if (block.type !== 'image') return { ...block, children }
      const { name, align, width } = readLayout(block.props.name)
      return {
        ...block,
        children,
        props: { ...block.props, name, textAlignment: align, previewWidth: width ?? block.props.previewWidth },
      }
    })
  const markdownNow = () =>
    storedMarkdown(editor.blocksToMarkdownLossy(placed(editor.document)), urls.current)

  function load(markdown: string) {
    loading.current = true
    const blocks = editor.tryParseHTMLToBlocks(
      markdownToHtml(displayMarkdown(tidyMarkdown(markdown), resolve, urls.current), (src) =>
        urls.current.has(src),
      ),
    )
    if (blocks.length) editor.replaceBlocks(editor.document, unplaced(blocks as Block[]))
    emitted.current = markdown
    loading.current = false
  }

  useEffect(() => {
    live.current = true
    load(text)
    const root = document.documentElement
    const observer = new MutationObserver(() => setDark(root.dataset.theme === 'dark'))
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      live.current = false
      observer.disconnect()
      for (const url of blobs.current.values()) URL.revokeObjectURL(url)
    }
  }, [editor])

  useEffect(() => {
    if (text !== emitted.current) load(text)
  }, [text, editor])

  async function addCover(file: File) {
    setBusy(true)
    try {
      const data = await encodeImage(file)
      if (!live.current || sessionRef.current.workingDraft === undefined) return
      const id = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      sessionRef.current.images ??= {}
      sessionRef.current.images[id] = data
      sessionRef.current.draftCover = id
      onChange(markdownNow())
    } catch (error) {
      if (live.current) notify((error as Error).message)
    } finally {
      if (live.current) setBusy(false)
    }
  }

  return (
    <>
      {slot &&
        !preview &&
        createPortal(
          <button
            type="button"
            className="basic cover-action"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <PanelTop size={16} />
            {hasCover ? 'Change cover' : 'Add cover'}
          </button>,
          slot,
        )}
      <input
        hidden
        style={{ display: 'none' }}
        type="file"
        accept={fileTypes}
        ref={picker}
        aria-label="Choose cover image"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void addCover(file)
        }}
      />
      <BlockNoteView
        editor={editor}
        editable={!preview}
        theme={dark ? 'dark' : 'light'}
        formattingToolbar={!preview}
        linkToolbar={!preview}
        slashMenu={false}
        sideMenu={!preview}
        filePanel={!preview}
        tableHandles={!preview}
        emojiPicker={false}
        portalElements={editorPortals}
        aria-label={preview ? 'Synthesis preview' : 'Draft'}
        onChange={() => {
          if (loading.current) return
          const next = markdownNow()
          if (next === emitted.current) return
          emitted.current = next
          onChange(next)
        }}
      >
        {!preview && <SuggestionMenuController
          triggerCharacter="/"
          shouldOpen={(state) => !state.selection.$from.parent.type.isInGroup('tableContent')}
          floatingUIOptions={{
            useFloatingOptions: {
              placement: 'bottom-start',
              middleware: [
                offset(8),
                flip({ padding: 12, fallbackStrategy: 'bestFit' }),
                shift({ padding: 12 }),
                size({
                  padding: 12,
                  rootBoundary: 'viewport',
                  apply({ availableHeight, elements }) {
                    const height = Math.min(420, Math.max(availableHeight, 280))
                    elements.floating.style.maxHeight = height + 'px'
                  },
                }),
              ],
            },
          }}
        />}
      </BlockNoteView>
    </>
  )
}
