import { request, refreshAccount } from './openrouter.ts'
import type { Settings, Session, Workspace, Turn, Version } from '../core/types.ts'
import { freshSession } from './workspace.js'
import { prepareWorkspace } from './library.js'

type RecordData = {
  id: string
  revision: string
  metadata: Partial<Session & Settings>
  messages: Turn[]
  versions: Version[]
}
type Cursor = { revision: string; messages: number; versions: number }
export function localCopy(): Workspace | null {
  try {
    const raw = localStorage.getItem('tandem.workspace.v1')
    const db = raw && JSON.parse(raw)
    if (db && db.sessions?.length && !localStorage.getItem('tandem.migrated')) return db
  } catch {}
  return null
}
export async function openWorkspace() {
  const { display, records }: { display: string; records: RecordData[] } = await (
    await request('workspace')
  ).json()
  const settings = records.find((row) => row.id === 'settings')?.metadata
  const sessions = records
    .filter((row) => row.id !== 'settings')
    .map(({ metadata, id, messages, versions }) => ({ ...metadata, id, messages, versions }) as Session)
  if (!sessions.length) sessions.push(freshSession())
  const current = sessionStorage.getItem('tandem.active')
  const db: Workspace = {
    library: settings?.library || { team: [], roles: {} },
    accounts: settings?.accounts || [],
    name: settings?.name || display,
    enter: settings?.enter ?? true,
    sessions,
    active: sessions.find((s) => s.id === current)?.id || sessions[0].id,
  }
  await Promise.allSettled(db.accounts.map((a) => refreshAccount(a.id)))
  prepareWorkspace(db)
  return { db, records }
}

export function createWriter(records: RecordData[], report: (msg: string) => void) {
  const cursors = new Map<string, Cursor>(
    records.map((r) => [
      r.id,
      { revision: r.revision, messages: r.messages.length, versions: r.versions.length },
    ]),
  )
  const queue = new Map<string, Session | Settings | null>()
  let timer: ReturnType<typeof setTimeout>, active: Promise<void> | undefined
  async function drain() {
    for (const [id, value] of queue) {
      queue.delete(id)
      const cursor = cursors.get(id) || { revision: '', messages: 0, versions: 0 }
      const { messages = [], versions = [], ...metadata } = (value || {}) as Partial<Session>
      const next = { revision: '', messages: messages.length, versions: versions.length }
      const body = {
        revision: cursor.revision,
        metadata: value ? metadata : null,
        messages: messages.slice(cursor.messages),
        versions: versions.slice(cursor.versions),
      }
      try {
        const result = await request('records/' + id, body, undefined, 'PUT')
        next.revision = (await result.json()).revision
        cursors.set(id, next)
      } catch (e) {
        if (!queue.has(id)) queue.set(id, value)
        report((e as Error).message)
        return
      }
    }
    report('')
  }
  function flush() {
    clearTimeout(timer)
    if (!active)
      active = drain().finally(() => {
        active = undefined
      })
    return active
  }
  function enqueue(id: string, value: Session | Settings | null) {
    queue.set(id, value)
    clearTimeout(timer)
    timer = setTimeout(flush, 350)
  }
  return {
    session: (s: Session) => enqueue(s.id, s),
    remove: (id: string) => enqueue(id, null),
    settings: ({ library, accounts, name, enter }: Workspace) =>
      enqueue('settings', { library, accounts, name, enter }),
    flush,
    pending: () => !!active || !!queue.size,
  }
}
