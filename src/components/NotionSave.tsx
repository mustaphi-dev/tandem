import { useState } from 'react'
import type { Store } from '../store.ts'
import { saveToNotion } from '../tools.ts'
import { ConnectButton, ToolSearch, useTask, useTools } from './ToolFiles'
import { Dialog } from './ui/dialog'
import './attachments.css'

/** Saves the current synthesis as a new page, inside a page the person chooses. */
export function NotionSave({ store, close }: { store: Store; close: () => void }) {
  const s = store.session
  const { tools, reload } = useTools()
  const { busy, error, run } = useTask()
  const [page, setPage] = useState<string>()
  return (
    <Dialog title={page === undefined ? 'Save to Notion' : 'Saved to Notion'} close={close}>
      <div className="modal-body notion-save">
        {page !== undefined ? (
          page ? (
            <a className="publish-link" href={page} target="_blank" rel="noreferrer">
              Open in Notion ↗
            </a>
          ) : (
            <p>You’ll find it in Notion, inside the page you chose.</p>
          )
        ) : !tools ? (
          <p role="status">Loading…</p>
        ) : !tools.notion?.connected ? (
          <ConnectButton tool="notion" done={reload} />
        ) : (
          <>
            <p>
              Choose the page to put it in.
              {/!\[[^\]\n]*\]\(images\//.test(s.versions.at(-1)?.text || '') &&
                ' Images aren’t included.'}
            </p>
            <ToolSearch
              tool="notion"
              busy={busy}
              label="Search pages"
              empty={<p>No pages shared with Tandem.</p>}
              choose={({ id }) =>
                void run(id, async () =>
                  setPage(await saveToNotion(id, s.title, s.versions.at(-1)?.text || '')),
                )
              }
            />
            {error && (
              <p className="attachment-error" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
