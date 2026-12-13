import { request, refreshAccount } from './openrouter.ts'
import {
  builtin,
  type Settings,
  type Session,
  type Workspace,
  type Turn,
  type Version,
} from '../core/types.ts'
import { preferences, newSession, isUntouched, applyDefaults } from './session.ts'
import { prepareWorkspace, seedLibrary } from './library.js'

type RecordData = {
  id: string
  revision: string
  metadata: Partial<Session & Settings>
  messages: Turn[]
  versions: Version[]
}
type Cursor = { revision: string; messages: number; versions: number }
export async function openWorkspace() {
  const {
    display,
    records,
    hosted = false,
  }: { display: string; records: RecordData[]; hosted?: boolean } = await (
    await request('workspace')
  ).json()
  const settings = records.find((row) => row.id === 'settings')?.metadata
  const sessions = records
    .filter((row) => row.id !== 'settings')
    .map(({ metadata, id, messages, versions }) => ({ ...metadata, id, messages, versions }) as Session)
  const prefs = preferences(settings)
  if (!sessions.length) sessions.push(newSession(prefs.defaults))
  const current = sessionStorage.getItem('tandem.active')
  const db: Workspace = {
    library: settings?.library || { team: [], roles: {} },
    accounts: [builtin, ...(settings?.accounts || []).filter((a) => a.id !== builtin.id)],
    name: settings?.name || display,
    ...prefs,
    sessions,
    active: sessions.find((s) => s.id === current)?.id || sessions[0].id,
  }
  await Promise.allSettled(db.accounts.map((a) => refreshAccount(a.id)))
  seedLibrary(db.library)
  prepareWorkspace(db)
  for (const s of sessions) if (isUntouched(s)) applyDefaults(s, prefs.defaults)
  return { db, records, hosted }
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
      const images = metadata.images
      const uploads = images
        ? Object.fromEntries(Object.entries(images).filter(([, data]) => data))
        : undefined
      if (images) metadata.images = Object.fromEntries(Object.keys(images).map((id) => [id, '']))
      const next = { revision: '', messages: messages.length, versions: versions.length }
      const body = {
        revision: cursor.revision,
        metadata: value ? metadata : null,
        uploads,
        messages: messages.slice(cursor.messages),
        versions: versions.slice(cursor.versions),
      }
      try {
        const result = await request('records/' + id, body, undefined, 'PUT')
        next.revision = (await result.json()).revision
        if (images && uploads)
          for (const key of Object.keys(uploads)) {
            if (images[key] === uploads[key]) images[key] = ''
          }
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
    settings: (db: Workspace) => {
      const { library, accounts, name } = db
      enqueue('settings', { library, accounts, name, ...preferences(db) })
    },
    flush,
    pending: () => !!active || !!queue.size,
  }
}
