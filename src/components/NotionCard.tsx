import { useState } from 'react'
import { current } from '../../core/turns.ts'
import type { Turn } from '../../core/types.ts'
import { liveLinks } from '../live-files.ts'
import type { Store } from '../store.ts'
import { addToNotion } from '../tools.ts'
import { Markdown } from './Markdown.ts'
import { NotionSave } from './NotionSave'
import { useTask } from './ToolFiles'
import { NotionLogo } from './ToolMark'
import { Button } from './ui/button'

/** Text a model prepared for Notion. Nothing is saved until the person who asked clicks. */
export function NotionCard({ store, turn, filed }: { store: Store; turn: Turn; filed?: string }) {
  const { kind, title } = turn.filing!
  const add = kind === 'add'
  const text = turn.text
  const { busy, error, run } = useTask()
  const [choosing, setChoosing] = useState(false)
  const s = store.session
  const messages = current(s.messages)
  const before = messages.slice(
    0,
    messages.findIndex((m) => m.id === turn.id),
  )
  const asked = before.findLast((m) => m.author === 'You')
  // Saving uses their account, so nobody else in a shared session is offered it.
  const mine = !!asked && (asked.byId ? asked.byId === store.db.user : !s.guest)
  const page = add
    ? liveLinks({ ...s, messages: before }, store.db.user).find(
        (link) =>
          link.tool === 'notion' && link.name.trim().toLowerCase() === title.trim().toLowerCase(),
      )
    : undefined
  return (
    <section className="notion-card" aria-label={'Text for Notion: ' + title}>
      <header>
        <NotionLogo />
        <b>{title}</b>
        <span>{add ? 'Add to page' : 'New page'}</span>
      </header>
      <div className="prose" tabIndex={0} role="group" aria-label="Preview">
        <Markdown text={text} />
      </div>
      {mine && (
        <footer>
          {filed === undefined ? (
            <>
              <Button
                className="small"
                disabled={!!busy}
                onClick={() =>
                  page
                    ? void run('add', async () => store.file(turn.id, await addToNotion(page.id, text)))
                    : setChoosing(true)
                }
              >
                {busy ? 'Adding…' : add ? 'Add to Notion' : 'Create in Notion'}
              </Button>
              <Button
                className="small"
                variant="ghost"
                disabled={!!busy}
                onClick={() => store.file(turn.id, '')}
              >
                Cancel
              </Button>
            </>
          ) : filed ? (
            <>
              <span role="status">{add ? 'Added' : 'Created'}</span>
              <a href={filed} target="_blank" rel="noreferrer">
                Open in Notion ↗
              </a>
            </>
          ) : (
            <span role="status">Cancelled</span>
          )}
        </footer>
      )}
      {error && (
        <p className="attachment-error" role="alert">
          {error}
        </p>
      )}
      {choosing && (
        <NotionSave
          title={title}
          text={text}
          add={add}
          saved={(url) => {
            setChoosing(false)
            store.file(turn.id, url)
          }}
          close={() => setChoosing(false)}
        />
      )}
    </section>
  )
}
