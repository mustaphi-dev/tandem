import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Github, LoaderCircle } from 'lucide-react'
import { readAttachment } from '../../core/attachments.ts'
import type { Attachment } from '../../core/types.ts'
import { encodeImage } from '../images.ts'
import { request } from '../openrouter.ts'

export function DriveLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 22">
      <path fill="#00ac47" d="M8 1.5 12 8.45 8.38 14.7H.38Q.38 14 .78 13.3L7 2.5Q7.45 1.8 8 1.5Z" />
      <path fill="#00832d" d="M8 1.5Q8.7 1.1 9.48 1.1H14.52Q15.3 1.1 16 1.5L12 8.45Z" />
      <path fill="#ffba00" d="M16 1.5Q16.55 1.8 17 2.5L23.22 13.3Q23.62 14 23.62 14.7H15.62L12 8.45Z" />
      <path
        fill="#0066da"
        d="M.38 14.7H8.38L4.38 21.63Q3.69 21.24 3.32 20.58L.78 16.1Q.38 15.45 .38 14.7Z"
      />
      <path fill="#2684fc" d="M8.38 14.7H15.62L19.62 21.63Q18.91 22 18.2 22H5.8Q5.09 22 4.38 21.63Z" />
      <path
        fill="#ea4335"
        d="M15.62 14.7H23.62Q23.62 15.45 23.22 16.1L20.68 20.58Q20.31 21.24 19.62 21.63Z"
      />
    </svg>
  )
}

// Sites whose files can be attached by link. `id` is also the server route.
export const linkTools = [
  {
    id: 'drive',
    name: 'Google Drive',
    logo: <DriveLogo />,
    hint: 'Shared files',
    account: 'Link your account to use your own Docs, Sheets and files.',
    help: 'Docs, Sheets, text and images accessible by link.',
    placeholder: 'Shared file link',
    home: {
      label: 'Open Drive',
      url: 'https://drive.google.com/drive/my-drive',
    },
  },
  {
    id: 'github',
    name: 'GitHub',
    logo: <Github aria-hidden="true" />,
    hint: 'Public files',
    account: 'Link your account to use your own repositories.',
    help: 'One file, or a repository for its README. Public repositories only.',
    placeholder: 'File or repository link',
    home: { label: 'Open GitHub', url: 'https://github.com' },
  },
] as const
export type LinkTool = (typeof linkTools)[number]

export async function readLink(id: LinkTool['id'], url: string, signal?: AbortSignal) {
  const response = await request(id, { url }, signal)
  const name = decodeURIComponent(response.headers.get('X-File-Name') || '')
  const file = new File([await response.blob()], name, {
    type: response.headers.get('X-File-Type') || '',
  })
  return readAttachment(file, encodeImage)
}

type Props = {
  tool: LinkTool
  add: (item: Attachment, data?: string) => void
  done: () => void
}

export function LinkImport({ tool, add, done }: Props) {
  const task = useRef<AbortController | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => () => task.current?.abort(), [])
  async function attach(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (task.current) return
    const url = String(new FormData(e.currentTarget).get('url') || '').trim()
    const controller = new AbortController()
    task.current = controller
    setBusy(true)
    setError('')
    try {
      const { item, data } = await readLink(tool.id, url, controller.signal)
      if (controller.signal.aborted) return
      add(item, data)
      done()
    } catch (err) {
      if (!controller.signal.aborted) setError((err as Error).message)
    } finally {
      task.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <form className="link-import" onSubmit={attach}>
      <input
        name="url"
        type="url"
        aria-label={tool.name + ' link'}
        placeholder={tool.placeholder}
        autoComplete="off"
        maxLength={2048}
        required
        readOnly={busy}
        onChange={() => setError('')}
      />
      <button className="primary" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle size={16} className="file-busy" />
            Importing
          </>
        ) : (
          'Attach'
        )}
      </button>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p>
          {tool.help}{' '}
          <a href={tool.home.url} target="_blank" rel="noreferrer">
            {tool.home.label} ↗
          </a>
        </p>
      )}
    </form>
  )
}
