import { useState } from 'react'
import { addToNotion, saveToNotion } from '../tools.ts'
import { ConnectButton, ToolSearch, useTask, useTools } from './ToolFiles'
import { Dialog } from './ui/dialog'
import './attachments.css'

/** Saves text as a new page inside a page the person chooses, or at the end of that page. */
export function NotionSave({
  title,
  text,
  add,
  saved,
  close,
}: {
  title: string
  text: string
  add?: boolean
  saved?: (url: string) => void
  close: () => void
}) {
  const { tools, reload } = useTools()
  const { busy, error, run } = useTask()
  const [page, setPage] = useState<string>()
  return (
    <Dialog
      title={page !== undefined ? 'Saved to Notion' : add ? 'Add to Notion' : 'Save to Notion'}
      close={close}
    >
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
              {add ? 'Choose the page to add it to.' : 'Choose the page to put it in.'}
              {/!\[[^\]\n]*\]\(images\//.test(text) && ' Images aren’t included.'}
            </p>
            <ToolSearch
              tool="notion"
              busy={busy}
              label="Search pages"
              empty={<p>No pages shared with Tandem.</p>}
              choose={({ id }) =>
                void run(id, async () => {
                  const url = await (add ? addToNotion(id, text) : saveToNotion(id, title, text))
                  if (saved) saved(url || 'https://www.notion.so/')
                  else setPage(url)
                })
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
