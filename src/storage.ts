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
type Membership = { owner: string; session: string; name: string; role?: string }
export type SharedData = {
  metadata: Partial<Session>
  messages: Turn[]
  versions: Version[]
  members: { id: string; name: string; role: 'view' | 'edit' }[]
  role?: 'owner' | 'view' | 'edit' | null
  total: number
}
export const sharedPath = (owner: string, id: string) =>
  'shared/' + encodeURIComponent(owner) + '/' + encodeURIComponent(id)
// The owner's composer, pending edits and sharing state stay private to the owner.
export function guestFields({ metadata, members, role }: SharedData) {
  const hidden = ['input', 'attachments', 'quoteId', 'images', 'inactive', 'initialDefaults', 'shared']
  if (role !== 'edit') hidden.push('workingDraft', 'draftBase', 'draftCover', 'proposal', 'decisions')
  const source = metadata as Session & Record<string, unknown>
  const rest = Object.fromEntries(Object.entries(source).filter(([key]) => !hidden.includes(key)))
  return { ...rest, members }
}
export function applyShared(s: Session, data: SharedData) {
  const known = new Set(s.versions.map((version) => version.number))
  for (const version of data.versions) if (!known.has(version.number)) s.versions.push(version)
  s.versions.sort((a, b) => a.number - b.number)
  s.members = data.members
  if (s.guest && (data.role === 'view' || data.role === 'edit')) s.guest.role = data.role
  if (!s.workingDraft && !s.proposal && data.metadata.context)
    s.context = { ...s.context, ...data.metadata.context }
  if (s.guest && !s.workingDraft && data.metadata.title) s.title = String(data.metadata.title)
}
export async function openWorkspace() {
  const {
    display,
    user,
    records,
    memberships = [],
    hosted = false,
  }: {
    display: string
    user: string
    records: RecordData[]
    memberships?: Membership[]
    hosted?: boolean
  } = await (await request('workspace')).json()
  const settings = records.find((row) => row.id === 'settings')?.metadata
  const sessions = records
    .filter((row) => row.id !== 'settings')
    .map(({ metadata, id, messages, versions }) => ({ ...metadata, id, messages, versions }) as Session)
  const prefs = preferences(settings)
  if (!sessions.length) sessions.push(newSession(prefs.defaults))
  const joined = await Promise.allSettled(
    memberships.map(async (m) => {
      const data: SharedData = await (await request(sharedPath(m.owner, m.session))).json()
      const s = {
        ...guestFields(data),
        id: m.session,
        input: '',
        messages: data.messages,
        versions: data.versions,
        guest: { owner: m.owner, name: m.name, role: m.role === 'view' ? 'view' : 'edit' },
      } as Session
      records.push({ id: s.id, revision: '', metadata: {}, messages: s.messages, versions: s.versions })
      return s
    }),
  )
  for (const result of joined) if (result.status === 'fulfilled') sessions.push(result.value)
  for (const s of sessions)
    if (s.guest && prefs.pins.includes(s.guest.owner + '/' + s.id)) s.pinned = true
  const current = sessionStorage.getItem('tandem.active')
  const db: Workspace = {
    library: settings?.library || { team: [], roles: {} },
    accounts: [builtin, ...(settings?.accounts || []).filter((a) => a.id !== builtin.id)],
    name: settings?.name || display,
    ...prefs,
    sessions,
    active: sessions.find((s) => s.id === current)?.id || sessions[0].id,
    user,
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
      if (metadata.guest) {
        if (metadata.guest.role === 'view') continue
        const fresh = messages.slice(cursor.messages)
        const path = sharedPath(metadata.guest.owner, id)
        try {
          if (fresh.length) {
            await request(path + '/turns', { messages: fresh, name: guestName })
            cursor.messages = messages.length
          }
          await request(path + '/draft', {
            context: metadata.context,
            ...(metadata.workingDraft ? { workingDraft: metadata.workingDraft } : {}),
            ...(metadata.proposal ? { proposal: metadata.proposal, decisions: metadata.decisions } : {}),
            versions: versions.slice(cursor.versions),
          })
          cursors.set(id, { ...cursor, messages: messages.length, versions: versions.length })
        } catch (e) {
          if (!queue.has(id)) queue.set(id, value)
          report((e as Error).message)
          return
        }
        continue
      }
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
  let guestName = ''
  return {
    session: (s: Session) => enqueue(s.id, s),
    // Turns merged from collaborators are already saved.
    seen: (id: string, count: number) => {
      const cursor = cursors.get(id)
      if (cursor && cursor.messages < count && !queue.has(id)) cursor.messages = count
    },
    name: (name: string) => (guestName = name),
    remove: (id: string) => enqueue(id, null),
    settings: (db: Workspace) => {
      const { library, accounts, name } = db
      enqueue('settings', { library, accounts, name, ...preferences(db) })
    },
    flush,
    pending: () => !!active || !!queue.size,
  }
}
