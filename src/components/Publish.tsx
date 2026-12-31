import * as Menu from '@radix-ui/react-dropdown-menu'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Download, FileText, FileType2, Globe, Hash, Link2 } from 'lucide-react'
import { request } from '../openrouter.ts'
import { printPart } from '../print.ts'
import { accessOf } from '../session.ts'
import type { Store } from '../store.ts'
import { NotionSave } from './NotionSave'
import { useTools } from './ToolFiles'
import { NotionLogo } from './ToolMark'
import { Button, IconButton } from './ui/button'
import { Dialog } from './ui/dialog'
import './message-menu.css'
import './session-menu.css'

type Published = { token: string | null; created?: number }

/** Publishes the saved synthesis as a page of its own, without the chat. Only the owner can. */
function PublishButton({ store }: { store: Store }) {
  const s = store.session
  const path = 'sessions/' + encodeURIComponent(s.id) + '/document'
  const [page, setPage] = useState<Published | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  // The button says whether the page is public, so this is read before the window opens.
  useEffect(() => {
    let live = true
    void request(path)
      .then((response) => response.json())
      .then((next) => live && setPage(next))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [path])
  const address = (token: string) => location.origin + '/#read=' + token
  async function copy(token: string) {
    const url = address(token)
    try {
      await navigator.clipboard.writeText(url)
      store.toast('Link copied.')
    } catch {
      store.toast('Link: ' + url)
    }
  }
  async function run(task: () => Promise<void>) {
    setBusy(true)
    try {
      await task()
    } catch (e) {
      store.toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const publish = () =>
    run(async () => {
      await store.writer.flush()
      const next = await (await request(path, { name: store.db.name })).json()
      const first = !page?.token
      setPage(next)
      if (first) await copy(next.token)
      else store.toast('Page updated.')
    })
  const unpublish = () =>
    run(async () => {
      await request(path, undefined, undefined, 'DELETE')
      setPage({ token: null })
      store.toast('The page is no longer public.')
    })
  const behind = !!page?.created && s.versions.at(-1)!.time > page.created
  return (
    <>
      <IconButton
        label={page?.token ? 'Published' : 'Publish'}
        className="publish"
        onClick={() => setOpen(true)}
      >
        <Globe />
        {page?.token && <i className="share-on" aria-hidden="true" />}
      </IconButton>
      {open && (
        <Dialog title={page?.token ? 'Published' : 'Publish synthesis'} close={() => setOpen(false)}>
          <div className="modal-body">
            {page?.token ? (
              <p>
                {behind
                  ? 'The page doesn’t have your latest version yet.'
                  : 'Anyone with the link can read it.'}
              </p>
            ) : (
              <p>
                Anyone with the link can read this version, with its images and your first name. The chat
                stays private.
              </p>
            )}
            {page?.token && (
              <a className="publish-link" href={address(page.token)} target="_blank" rel="noreferrer">
                {address(page.token)}
              </a>
            )}
          </div>
          <footer className="modal-footer">
            {page?.token ? (
              <>
                <Button variant="ghost" disabled={busy} onClick={() => void unpublish()}>
                  Unpublish
                </Button>
                {behind && (
                  <Button variant="outline" disabled={busy} onClick={() => void publish()}>
                    Update page
                  </Button>
                )}
                <Button disabled={busy} onClick={() => void copy(page.token!)}>
                  <Link2 size={16} /> Copy link
                </Button>
              </>
            ) : (
              <Button disabled={busy || !page} onClick={() => void publish()}>
                Publish
              </Button>
            )}
          </footer>
        </Dialog>
      )}
    </>
  )
}

/** Publish and download, in the synthesis header. `paper` is the synthesis as it is shown. */
export function SynthesisExport({
  store,
  paper,
}: {
  store: Store
  paper: RefObject<HTMLElement | null>
}) {
  const s = store.session
  const print = useRef(false)
  const { tools } = useTools()
  const [saving, setSaving] = useState(false)
  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger className="iconbtn" title="Download synthesis" aria-label="Download synthesis">
          <Download />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            className="action-menu"
            aria-label="Download synthesis"
            align="end"
            sideOffset={5}
            collisionPadding={10}
            loop
            // The print window stops the page, so the menu closes first.
            onCloseAutoFocus={() => {
              if (!print.current) return
              print.current = false
              if (paper.current) void printPart(paper.current, s.title)
            }}
          >
            <Menu.Item onSelect={() => void store.word(s)}>
              <FileText /> Word document
            </Menu.Item>
            <Menu.Item onSelect={() => (print.current = true)}>
              <FileType2 /> PDF
            </Menu.Item>
            <Menu.Item onSelect={() => void store.markdown(s)}>
              <Hash /> Markdown
            </Menu.Item>
            {tools?.notion && (
              <Menu.Item onSelect={() => setSaving(true)}>
                <NotionLogo /> Save to Notion
              </Menu.Item>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {saving && (
        <NotionSave
          title={s.title}
          text={s.versions.at(-1)?.text || ''}
          close={() => setSaving(false)}
        />
      )}
      {accessOf(s) === 'owner' && !store.unlocked.has(s.id) && s !== store.temporary && (
        <PublishButton key={s.id} store={store} />
      )}
    </>
  )
}
