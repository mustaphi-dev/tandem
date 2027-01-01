import { contextCopy, forgetFile, nextVersion, withoutFile, withoutVersions } from '../core/files.ts'
import { combine, combineSession } from './sync.ts'
import { request, refreshAccount, RequestError } from './openrouter.ts'
import {
  builtin,
  type Settings,
  type Session,
  type Workspace,
  type Turn,
  type Version,
} from '../core/types.ts'
import { preferences, openingSession, isUntouched, applyDefaults } from './session.ts'
import { prepareWorkspace, seedLibrary } from './library.js'
import { arrange } from './models.ts'

export type LockState = { pin: boolean; count: number }
export type RecordData = {
  id: string
  revision: string
  metadata: Partial<Session & Settings>
  messages: Turn[]
  versions: Version[]
}
type Cursor = {
  revision: string
  // The IDs of the messages saved. A count goes wrong when one arrives before another is saved.
  messages: Set<string>
  // The numbers of the versions the server has. It chooses them, so a higher one is not always newer.
  versions: Set<number>
  // Whether the last saved copy had an open draft or a synthesis review.
  // Clearing one of those is sent as null. Leaving the field out must not wipe it.
  draft: { working: boolean; proposal: boolean }
  // The fields as last saved or read, and as last sent when no answer came. As text, because the
  // session itself keeps changing. They show what this tab changed when another one saved first.
  base: string
  sent?: string
}
/** The open workspace, for changes made in another tab or on another device. */
type Here = {
  find: (id: string) => Session | Settings | undefined
  settings: (value: Settings) => void
  added: (record: RecordData) => void
  removed: (id: string, locked?: boolean) => void
  // A session now shows more than this tab put in it.
  changed: () => void
}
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
  const hidden = [
    'input',
    'attachments',
    'quoteId',
    'images',
    'inactive',
    'initialDefaults',
    'shared',
    'filed',
    'unlinked',
  ]
  if (role !== 'edit') hidden.push('workingDraft', 'draftBase', 'draftCover', 'proposal', 'decisions')
  const source = metadata as Session & Record<string, unknown>
  const rest = Object.fromEntries(Object.entries(source).filter(([key]) => !hidden.includes(key)))
  return { ...rest, members }
}
function sharedTeam(metadata: Partial<Session>) {
  if (!Array.isArray(metadata.team)) return
  const team = metadata.team.filter(
    (agent) => agent && typeof agent.handle === 'string' && typeof agent.family === 'string',
  )
  const roles = metadata.roles && typeof metadata.roles === 'object' ? metadata.roles : {}
  const lead = typeof metadata.lead === 'string' ? metadata.lead : ''
  const models = { team, roles, lead }
  // A tab with an older version can still say who answers first apart from the list.
  arrange(models, [lead])
  return models
}
/** Takes out the files and versions that were deleted elsewhere. */
function dropDeleted(s: Session, { gone, dropped }: Partial<Session>) {
  for (const id of gone || [])
    if (!s.gone?.includes(id))
      Object.assign(s, forgetFile(s, id), { messages: s.messages.map((m) => withoutFile(m, id)) })
  if (dropped?.length) Object.assign(s, withoutVersions(s, dropped))
}
/** Shared context as the server last sent it, to see what this tab changed since. */
const contexts = new WeakMap<Session, Session['context']>()
// `pending` means this tab has a save in flight, so a review or draft must stay as the
// person left it. `keepModels` means they are the ones changing the selection.
export function applyShared(
  s: Session,
  data: SharedData,
  options: { pending?: boolean; keepModels?: boolean } = {},
) {
  s.members = data.members
  dropDeleted(s, data.metadata)
  if (data.metadata.comparisons) s.comparisons = { ...data.metadata.comparisons, ...s.comparisons }
  if (!options.pending) {
    s.picks = data.metadata.picks
    s.summary = data.metadata.summary
  }
  if (s.guest && (data.role === 'view' || data.role === 'edit')) s.guest.role = data.role
  // A viewer cannot keep a draft or a version this tab invented. An editor can
  // keep an unsaved edit, but a restore belongs to the owner and never lands.
  const viewing = !!s.guest && s.guest.role === 'view'
  if (viewing) {
    s.versions = data.versions.slice().sort((a, b) => a.number - b.number)
    delete s.workingDraft
    delete s.draftBase
    delete s.draftCover
    delete s.proposal
    delete s.decisions
  } else {
    if (s.guest)
      s.versions = s.versions.filter(
        (version) =>
          data.versions.some((remote) => remote.number === version.number) ||
          !/^Restored\b/i.test(version.tag),
      )
    const known = new Set(s.versions.map((version) => version.number))
    for (const version of data.versions) if (!known.has(version.number)) s.versions.push(version)
    s.versions.sort((a, b) => a.number - b.number)
  }
  if (!s.workingDraft && !s.proposal && data.metadata.context) {
    const theirs = { ...data.metadata.context }
    // What was changed here and is not saved yet stays (#324).
    s.context =
      options.pending && contexts.has(s)
        ? combine(contexts.get(s), s.context, theirs)
        : { ...s.context, ...theirs }
    contexts.set(s, theirs)
  }
  if (s.guest && !s.workingDraft && data.metadata.title) s.title = String(data.metadata.title)
  if (!options.keepModels) {
    const models = sharedTeam(data.metadata)
    if (
      models &&
      (s.lead !== models.lead ||
        JSON.stringify(s.team) !== JSON.stringify(models.team) ||
        JSON.stringify(s.roles) !== JSON.stringify(models.roles))
    ) {
      s.team = models.team
      s.roles = models.roles
      s.lead = models.lead
    }
  }
  // Viewers can see the selection. The review and the open draft stay with editors.
  if (options.pending || (s.guest && s.guest.role !== 'edit')) return
  const proposal = data.metadata.proposal
  if (proposal && typeof proposal === 'object' && typeof proposal.text === 'string') {
    const decisions = Array.isArray(data.metadata.decisions) ? data.metadata.decisions : []
    if (
      s.proposal?.text !== proposal.text ||
      JSON.stringify(s.decisions) !== JSON.stringify(decisions)
    ) {
      s.proposal = proposal
      s.decisions = decisions
    }
  } else if (s.proposal) {
    delete s.proposal
    delete s.decisions
  }
  if (typeof data.metadata.workingDraft === 'string') {
    if (s.workingDraft !== data.metadata.workingDraft) s.workingDraft = data.metadata.workingDraft
  } else if (s.workingDraft !== undefined) {
    delete s.workingDraft
    delete s.draftBase
    delete s.draftCover
  }
}
// Only repeat the initial read. Invites, writes and paid model calls must never be replayed.
async function workspaceSnapshot() {
  const read = () => request('workspace', undefined, AbortSignal.timeout(20000))
  try {
    return await read()
  } catch (error) {
    if (!(error instanceof RequestError) || ![502, 503, 504].includes(error.status)) throw error
    await new Promise((resolve) => setTimeout(resolve, 2000))
    return read()
  }
}

export const sessionsFrom = (records: RecordData[]) =>
  records.map(
    ({ metadata, id, messages, versions }) => ({ ...metadata, id, messages, versions }) as Session,
  )

/** Reads the locked sessions with the right PIN. The key goes with every later request about them. */
export async function openLocked(pin: string, library: Workspace['library']) {
  const { key, records }: { key: string; records: RecordData[] } = await (
    await request('lock/open', { pin })
  ).json()
  const sessions = sessionsFrom(records)
  prepareWorkspace({ sessions, library, accounts: [] })
  return { key, records, sessions }
}
export async function openWorkspace() {
  const {
    display,
    user,
    records,
    memberships = [],
    hosted = false,
    locked = { pin: false, count: 0 },
  }: {
    display: string
    user: string
    records: RecordData[]
    memberships?: Membership[]
    hosted?: boolean
    locked?: LockState
  } = await (await workspaceSnapshot()).json()
  const settings = records.find((row) => row.id === 'settings')?.metadata
  const owned = sessionsFrom(records.filter((row) => row.id !== 'settings'))
  const sessions = owned.filter((s) => !s.library)
  const files = owned.filter((s) => s.library)
  const prefs = preferences(settings)
  const extras = AbortSignal.timeout(15000)
  const joined = await Promise.allSettled(
    memberships.map(async (m) => {
      const response = await request(sharedPath(m.owner, m.session), undefined, extras)
      const data: SharedData = await response.json()
      const s = {
        ...guestFields(data),
        id: m.session,
        input: '',
        messages: data.messages,
        versions: data.versions,
        guest: { owner: m.owner, name: m.name, role: m.role === 'view' ? 'view' : 'edit' },
      } as Session
      records.push({
        id: s.id,
        revision: '',
        metadata: { workingDraft: s.workingDraft, proposal: s.proposal },
        messages: s.messages,
        versions: s.versions,
      })
      return s
    }),
  )
  for (const result of joined) if (result.status === 'fulfilled') sessions.push(result.value)
  for (const s of sessions)
    if (s.guest && prefs.pins.includes(s.guest.owner + '/' + s.id)) s.pinned = true
  const db: Workspace = {
    library: settings?.library || { team: [], roles: {} },
    accounts: [builtin, ...(settings?.accounts || []).filter((a) => a.id !== builtin.id)],
    name: settings?.name || display,
    ...prefs,
    sessions,
    files,
    active: '',
    user,
  }
  await Promise.allSettled(db.accounts.map((a) => refreshAccount(a.id, extras)))
  seedLibrary(db.library)
  prepareWorkspace(db)
  db.active = openingSession(sessions, sessionStorage.getItem('tandem.active'), prefs.defaults).id
  for (const s of sessions) if (isUntouched(s)) applyDefaults(s, prefs.defaults)
  return { db, records, hosted, locked }
}

export const settingsOf = (db: Workspace): Settings => ({
  library: db.library,
  accounts: db.accounts,
  name: db.name,
  ...preferences(db),
})
/** Adds the versions saved elsewhere. `saved` holds the numbers this tab knew the server had. */
function addVersions(s: Session, theirs: Version[], saved = new Set<number>()) {
  for (const version of theirs) {
    if (saved.has(version.number)) continue
    // The server gave this tab's version a number, but the answer was lost.
    const mine = s.versions.find(
      (v) => !saved.has(v.number) && v.time === version.time && v.text === version.text,
    )
    const taken = s.versions.find((v) => v !== mine && v.number === version.number)
    if (taken) taken.number = Math.max(nextVersion(s), ...theirs.map((v) => v.number + 1))
    if (mine) mine.number = version.number
    else s.versions.push(version)
    s.versions.sort((a, b) => a.number - b.number)
  }
}

const blankDraft = { working: false, proposal: false }
/**
 * Takes over the numbers the server gave the versions in `sent` (ADR-0052). Null means the owner
 * deleted that version. `saved` holds the numbers the server has.
 */
function takeNumbers(
  s: Pick<Session, 'versions' | 'dropped'>,
  sent: Version[],
  numbers: (number | null)[] = [],
  saved: Set<number>,
) {
  const waiting = s.versions.filter((v) => !sent.includes(v) && !saved.has(v.number))
  sent.forEach((v, i) => saved.add((v.number = numbers[i] ?? v.number)))
  const same = (a: Version, b: Version) => a.number === b.number && a.time === b.time && a.text === b.text
  s.versions = s.versions.filter((v) =>
    sent.includes(v)
      ? // Sent twice when a check brought it back before a retry.
        numbers[sent.indexOf(v)] !== null && sent.find((mine) => same(mine, v)) === v
      : // A check that ran meanwhile may have brought the same version back already.
        !sent.some((mine) => same(mine, v)),
  )
  const sort = () => s.versions.sort((a, b) => a.number - b.number)
  sort()
  // Versions made during the save move out of the way.
  for (const v of waiting)
    if (s.versions.some((other) => other !== v && other.number === v.number)) {
      v.number = nextVersion(s)
      sort()
    }
}
/** A record's own fields as text. Messages, versions and picture data are saved apart from it. */
function fieldsOf(value: object) {
  const { id: _id, messages: _messages, versions: _versions, ...fields } = value as Partial<Session>
  const { images } = fields
  if (images) fields.images = Object.fromEntries(Object.keys(images).map((id) => [id, '']))
  return JSON.stringify(fields)
}
// The server takes 8 MB in one request (ADR-0067).
const mostSent = 8_000_000
const sizeOf = (value: unknown) =>
  new Blob([typeof value === 'string' ? value : JSON.stringify(value)]).size
/** The first of these that fit in one request beside what it already holds. At least one, so a save always moves on. */
function fitting<T>(items: T[], held = 0) {
  const end = items.findIndex((item) => (held += sizeOf(item) + 1) > mostSent)
  return end < 0 ? items : items.slice(0, end || 1)
}
export function createWriter(records: RecordData[], report: (msg: string) => void, here?: Here) {
  const cursorOf = (r: RecordData): [string, Cursor] => [
    r.id,
    {
      revision: r.revision,
      messages: new Set(r.messages.map((message) => message.id)),
      versions: new Set(r.versions.map((version) => version.number)),
      draft: {
        working: typeof r.metadata.workingDraft === 'string',
        proposal: !!r.metadata.proposal,
      },
      base: fieldsOf(r.metadata),
    },
  ]
  const cursors = new Map<string, Cursor>(records.map(cursorOf))
  // The last message of each session that the server returned. A save does not move it: another
  // person's message can be stored before the one just saved.
  const returned = new Map(records.map((r) => [r.id, r.messages.at(-1)?.id]))
  const queue = new Map<string, Session | Settings | null>()
  // Set when someone chooses the session's models. Dropping an unavailable model
  // on load must not publish that smaller list back to the shared session.
  const modelEdits = new WeakSet<Session>()
  let timer: ReturnType<typeof setTimeout>, active: Promise<void> | undefined
  let checking = false
  /**
   * Reads a record that another tab or device saved, and adds what this tab changed to it.
   * Returns whether the record still exists.
   */
  async function catchUp(id: string, value?: Session | Settings | null) {
    const response = await request('records/' + encodeURIComponent(id)).catch((e) => {
      if (e instanceof RequestError && e.status === 404) return
      throw e
    })
    if (!response) {
      cursors.delete(id)
      queue.delete(id)
      here?.removed(id)
      return false
    }
    const record: RecordData = await response.json()
    const old = cursors.get(id)
    const [, cursor] = cursorOf(record)
    cursors.set(id, cursor)
    // It can have changed again, or been deleted here, while this was read.
    if (queue.has(id)) value = queue.get(id)
    if (value === undefined) {
      returned.set(id, record.messages.at(-1)?.id)
      here?.added(record)
      return true
    }
    if (!value) return true
    const theirs: Record<string, any> = JSON.parse(cursor.base)
    const base: Record<string, any> = JSON.parse(old?.base || '{}')
    // This tab's own save, when only its answer was lost, is not someone else's change.
    const sent: Record<string, any> = JSON.parse(old?.sent || '{}')
    for (const field of Object.keys(sent))
      if (JSON.stringify(sent[field]) === JSON.stringify(theirs[field])) base[field] = theirs[field]
    if (id === 'settings') {
      const settings = combine(base, value, theirs)
      here?.settings(settings)
      if (queue.has(id)) queue.set(id, settings)
      return settings
    }
    const s = value as Session
    dropDeleted(s, record.metadata)
    const mine = Object.fromEntries(
      Object.entries(s).filter(([field]) => !['id', 'messages', 'versions'].includes(field)),
    )
    const { all, other } = combineSession(base, mine, theirs, modelEdits.has(s))
    for (const field of Object.keys(mine)) if (!(field in all)) delete (s as Record<string, any>)[field]
    Object.assign(s, all)
    received(s, record.messages)
    addVersions(s, record.versions, old?.versions)
    if (other)
      s.versions.push({
        at: s.messages.length,
        context: contextCopy(s.context),
        ...theirs.draftBase,
        number: nextVersion(s),
        tag: 'Draft from another device',
        time: Date.now(),
        text: other,
      })
    here?.changed()
    return true
  }
  /** Takes in everything that changed while this tab was away. */
  async function check() {
    const { records }: { records: { id: string; revision: string }[] } = await (await request('records')).json()
    const now = new Map(records.map((r) => [r.id, r.revision]))
    // ponytail: one request for each changed record. Ask for several at once if people have many.
    for (const id of new Set([...now.keys(), ...cursors.keys()])) {
      const known = cursors.get(id)?.revision
      // Without a revision it is someone else's session, which poll() reads.
      if (known === '' || known === now.get(id) || queue.has(id)) continue
      try {
        await catchUp(id, here?.find(id))
      } catch (e) {
        // Locked, here or elsewhere. Its PIN brings it back. The rest is still read.
        if (!(e instanceof RequestError && e.status === 423)) throw e
        cursors.delete(id)
        here?.removed(id, true)
      }
    }
  }
  async function drain() {
    const again = new Map<string, number>()
    // One session the server refuses must not hold back the others. Without a connection, all wait.
    const failed = new Map<string, Session | Settings | null>()
    let problem = ''
    for (const [id, value] of queue) {
      queue.delete(id)
      failed.delete(id)
      const cursor = cursors.get(id) || {
        revision: '',
        messages: new Set<string>(),
        versions: new Set<number>(),
        draft: { ...blankDraft },
        base: '{}',
      }
      const { messages = [], versions = [], ...metadata } = (value || {}) as Partial<Session>
      if (metadata.guest) {
        const session = value as Session
        if (metadata.guest.role === 'view') {
          modelEdits.delete(session)
          continue
        }
        const fresh = messages.filter((message) => !cursor.messages.has(message.id))
        const sent = versions.filter(
          (version) => !cursor.versions.has(version.number) && !/^Restored\b/i.test(version.tag || ''),
        )
        const path = sharedPath(metadata.guest.owner, id)
        const had = cursor.draft || blankDraft
        const shareModels = modelEdits.has(session)
        const draft: Record<string, unknown> = {
          context: metadata.context,
          comparisons: metadata.comparisons,
          picks: metadata.picks,
          summary: metadata.summary || null,
          gone: metadata.gone,
          versions: sent,
        }
        if (typeof metadata.workingDraft === 'string') draft.workingDraft = metadata.workingDraft
        else if (had.working) draft.workingDraft = null
        if (metadata.proposal) {
          draft.proposal = metadata.proposal
          draft.decisions = metadata.decisions || []
        } else if (had.proposal) draft.proposal = null
        if (shareModels) {
          draft.team = metadata.team || []
          draft.roles = metadata.roles || {}
          draft.lead = metadata.lead || ''
        }
        try {
          // The draft carries the team, so a model added in this sync is saved before its first reply.
          // A draft the server refuses (400, such as an owner's brief over its limit) would be refused
          // on every retry, so it must not hold back the turns. Any other failure retries with the draft first.
          const drafted = await request(path + '/draft', draft).catch((e: Error) => e)
          if (drafted instanceof Error && !(drafted instanceof RequestError && drafted.status === 400))
            throw drafted
          if (!(drafted instanceof Error))
            takeNumbers(session, sent, (await drafted.json()).versions, cursor.versions)
          // The server takes 100 at a time, and an import can be longer. Counted per part, so a retry
          // sends only what is missing.
          for (let i = 0, part; (part = fitting(fresh.slice(i, i + 100))).length; i += part.length) {
            await request(path + '/turns', { messages: part, name: guestName })
            for (const message of part) cursor.messages.add(message.id)
          }
          // The message names its pictures, so it goes first. What is sent has an empty value from then on.
          for (const { attachments } of messages)
            for (const { kind, id: key } of attachments || []) {
              const data = kind === 'image' && session.images?.[key]
              if (!data) continue
              await request(path + '/images/' + key, { data })
              session.images![key] = ''
            }
          if (drafted instanceof Error) throw drafted
          // A selection made while this save was in flight still has to go out.
          if (shareModels && !queue.has(id)) modelEdits.delete(session)
          cursor.draft = {
            working: 'workingDraft' in draft ? typeof draft.workingDraft === 'string' : had.working,
            proposal: 'proposal' in draft ? !!draft.proposal : had.proposal,
          }
          cursors.set(id, cursor)
        } catch (e) {
          failed.set(id, value)
          problem ||= (e as Error).message
          if (e instanceof RequestError) continue
          break
        }
        continue
      }
      const images = metadata.images
      const waiting = Object.entries(images || {}).filter(([, data]) => data)
      if (images) metadata.images = Object.fromEntries(Object.keys(images).map((id) => [id, '']))
      // ADR-0013: a guest may have changed a shared session's models since this tab last polled.
      // Without `team` the server keeps the stored model fields, so send them only when this person chose them.
      if (metadata.shared && cursor.revision && !modelEdits.has(value as Session)) {
        delete metadata.team
        delete metadata.roles
        delete metadata.lead
        delete metadata.target
      }
      const next = {
        ...cursor,
        messages: value ? cursor.messages : new Set<string>(),
        versions: value ? cursor.versions : new Set<number>(),
      }
      const sent = versions.filter((version) => !cursor.versions.has(version.number))
      const fresh = messages.filter((message) => !cursor.messages.has(message.id))
      // What does not fit in this request goes in the next one.
      let written = fieldsOf(metadata)
      const held = fresh.length > 0 && sizeOf(written) + sizeOf(fresh[0]) > mostSent
      if (held && metadata.context) {
        // Shared context waits for the messages. Until then the saved copy keeps the files it had.
        const { context } = JSON.parse(cursor.base || '{}') as Partial<Session>
        metadata.context = { ...metadata.context, files: context?.files }
        written = fieldsOf(metadata)
      }
      const parts = fitting([...fresh, ...sent, ...waiting.slice(0, 4)], sizeOf(written))
      const messagesNow = fresh.slice(0, parts.length)
      const versionsNow = sent.slice(0, Math.max(0, parts.length - fresh.length))
      const uploads = images
        ? Object.fromEntries(waiting.slice(0, Math.max(0, parts.length - fresh.length - sent.length)))
        : undefined
      const body = {
        revision: cursor.revision,
        metadata: value ? metadata : null,
        uploads,
        messages: messagesNow,
        versions: versionsNow,
      }
      try {
        const result = await request('records/' + id, body, undefined, 'PUT')
        const saved = await result.json()
        next.revision = saved.revision
        next.base = written
        next.sent = undefined
        for (const message of messagesNow) next.messages.add(message.id)
        if (versionsNow.length) takeNumbers(value as Session, versionsNow, saved.versions, next.versions)
        if (value && !queue.has(id)) modelEdits.delete(value as Session)
        if (images && uploads)
          for (const key of Object.keys(uploads)) {
            if (images[key] === uploads[key]) images[key] = ''
          }
        const more = held || fresh.length + sent.length + waiting.length > parts.length
        if (more && !queue.has(id)) queue.set(id, value)
        cursors.set(id, next)
      } catch (caught) {
        let e = caught as Error
        const tries = again.get(id) || 0
        if (e instanceof RequestError && e.status === 409 && tries < 3) {
          again.set(id, tries + 1)
          try {
            const kept = await catchUp(id, value)
            // Saved again at the end of this same loop, now on top of the newer copy.
            if (kept && !queue.has(id)) queue.set(id, kept === true ? value : kept)
            continue
          } catch (reading) {
            e = reading as Error
          }
          // No answer, or one that says nothing about whether it was stored (#329).
        } else if (!(e instanceof RequestError) || e.status >= 500)
          cursors.set(id, { ...cursor, sent: written })
        failed.set(id, value)
        problem ||=
          e instanceof RequestError && e.status === 409
            ? 'This is being changed somewhere else too. Retry in a moment.'
            : e.message
        if (!(e instanceof RequestError)) break
      }
    }
    for (const [id, value] of failed) if (!queue.has(id)) queue.set(id, value)
    report(problem)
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
  /**
   * Takes in what a check returned, in the server's order: each new message goes after the one
   * the server returned before it. Returns whether anything was new.
   */
  function received(s: Session, turns: Turn[]) {
    const saved = cursors.get(s.id)?.messages
    const known = new Set(s.messages.map((message) => message.id))
    let added = false
    for (const turn of turns) {
      if (!known.has(turn.id)) {
        const last = returned.get(s.id)
        s.messages.splice(s.messages.findIndex((message) => message.id === last) + 1, 0, turn)
        added = true
      }
      returned.set(s.id, turn.id)
      saved?.add(turn.id)
    }
    return added
  }
  let guestName = ''
  return {
    /** Remembers how a record was opened, after loading brought it up to date. */
    opening: (id: string, value: Session | Settings) => {
      const cursor = cursors.get(id)
      if (cursor) cursor.base = fieldsOf(value)
    },
    /** Reads what changed in other tabs and on other devices. Waits for a save that is going. */
    check: async () => {
      await flush()
      if (active || queue.size) return
      checking = true
      active = check()
        .catch(() => {}) // Tried again the next time this tab is opened.
        .then(() => {
          checking = false
          if (queue.size) return drain()
        })
        .finally(() => {
          active = undefined
        })
      return active
    },
    session: (s: Session) => enqueue(s.id, s),
    received,
    name: (name: string) => (guestName = name),
    remove: (id: string) => enqueue(id, null),
    settings: (db: Workspace) => {
      enqueue('settings', settingsOf(db))
    },
    flush,
    // The server changed the session itself, so the next save starts from there.
    revised: (id: string, revision: string) => {
      const cursor = cursors.get(id)
      if (cursor) cursor.revision = revision
    },
    // Sessions read after the page opened, such as locked ones.
    opened: (records: RecordData[]) => {
      for (const record of records) {
        cursors.set(...cursorOf(record))
        returned.set(record.id, record.messages.at(-1)?.id)
      }
    },
    pending: () => (!!active && !checking) || !!queue.size,
    modelsChanged: (s: Session) => modelEdits.add(s),
    modelsPending: (s: Session) => modelEdits.has(s),
  }
}
