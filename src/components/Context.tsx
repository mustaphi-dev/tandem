import { linkAttachment, readAttachment } from '../../core/attachments.ts'
import type { Attachment, Context as Shared } from '../../core/types.ts'
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Store } from '../store.ts'
import { formats, titleFrom } from '../workspace.js'
import { encodeImage } from '../images.ts'
import { IconButton } from './ui/button'

const maxFiles = 4
// The maxLength values match the guest /draft limits in draftFields (server/api.ts).

export function ContextPanel({ store }: { store: Store }) {
  const s = store.session
  const view = store.viewOnly()
  const [draft, setDraft] = useState<Shared>(s.context)
  const [link, setLink] = useState('')
  const timer = useRef(0)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setDraft(s.context)
    setLink('')
  }, [s.id])
  useEffect(
    () => () => {
      if (!timer.current) return
      clearTimeout(timer.current)
      store.save(s)
    },
    [s, store],
  )
  function commit(next: Shared) {
    const files = next.files?.length ? next.files : undefined
    const packed = { ...next, files }
    setDraft(packed)
    s.context = packed
    if (s.title === 'New session' && packed.brief.trim()) s.title = titleFrom(packed.brief)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => store.save(s), 400)
  }
  function patch(part: Partial<Shared>) {
    commit({ ...draft, ...part, files: draft.files })
  }
  async function addFiles(list: FileList | File[]) {
    if (view) return
    const files = [...(draft.files || [])]
    for (const item of list) {
      if (files.length >= maxFiles) {
        store.toast('Shared context holds up to ' + maxFiles + ' files.')
        break
      }
      try {
        const read = await readAttachment(item, encodeImage)
        files.push(read.item)
        if (read.data) {
          s.images = { ...s.images, [read.item.id]: read.data }
        }
      } catch (e) {
        store.toast((e as Error).message)
      }
    }
    commit({ ...draft, files })
  }
  function addLink() {
    if (view || !link.trim()) return
    const files = [...(draft.files || [])]
    if (files.length >= maxFiles) return store.toast('Shared context holds up to ' + maxFiles + ' files.')
    try {
      files.push(linkAttachment(link))
      setLink('')
      commit({ ...draft, files })
    } catch (e) {
      store.toast((e as Error).message)
    }
  }
  function remove(item: Attachment) {
    const files = (draft.files || []).filter((file) => file.id !== item.id)
    const stillUsed = [s, ...s.messages].some((turn) =>
      turn.attachments?.some((file) => file.id === item.id),
    )
    if (!stillUsed && s.images && item.kind === 'image') delete s.images[item.id]
    commit({ ...draft, files })
  }
  return (
    <div
      className="context-sheet"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files)
      }}
    >
      <header>
        <div>
          <h2>Shared context</h2>
          <p>The brief and these files are read on every message.</p>
        </div>
        <IconButton
          label="Back to conversation"
          onClick={() => {
            store.contextOpen = false
            store.refresh()
          }}
        >
          <X size={18} />
        </IconButton>
      </header>
      <label>
        Brief
        <textarea
          rows={6}
          maxLength={8000}
          value={draft.brief}
          disabled={view}
          placeholder="What this session is about, in as much detail as you want."
          onChange={(e) => patch({ brief: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Audience
          <input
            maxLength={2000}
            value={draft.audience}
            disabled={view}
            placeholder="Who this is for"
            onChange={(e) => patch({ audience: e.target.value })}
          />
        </label>
        <label>
          Deliverable
          <input
            list="context-formats"
            maxLength={80}
            value={draft.format}
            disabled={view}
            onChange={(e) => patch({ format: e.target.value })}
          />
          <datalist id="context-formats">
            {formats.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
      </div>
      <label>
        Constraints
        <textarea
          rows={3}
          maxLength={4000}
          value={draft.constraints}
          disabled={view}
          placeholder="Limits, decisions already made, things to avoid."
          onChange={(e) => patch({ constraints: e.target.value })}
        />
      </label>
      <label>
        Files
        <span className="context-note">
          Notes, code, tables and images stay with the session. A file on a message is only for that turn. A link is
          passed as its address.
        </span>
      </label>
      <div className="context-drop">
        <button type="button" className="basic" disabled={view} onClick={() => file.current?.click()}>
          Add files
        </button>
        <span>or drop them here</span>
        <input
          ref={file}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {!!draft.files?.length && (
        <ul className="context-files">
          {draft.files.map((item) => (
            <li key={item.id}>
              <span>{item.name}</span>
              <button type="button" aria-label={'Remove ' + item.name} disabled={view} onClick={() => remove(item)}>
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="context-link"
        onSubmit={(e) => {
          e.preventDefault()
          addLink()
        }}
      >
        <input
          value={link}
          disabled={view}
          placeholder="https://"
          aria-label="Add a link to shared context"
          onChange={(e) => setLink(e.target.value)}
        />
        <button type="submit" className="basic" disabled={view || !link.trim()}>
          Add link
        </button>
      </form>
    </div>
  )
}
