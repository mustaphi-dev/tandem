import { sql } from 'drizzle-orm'
import { goneFrom, withoutCopies, withoutFile } from '../core/files.ts'
import type { Attachment, Role } from '../core/types.ts'
import { isModelName } from '../src/models.ts'
import { insertVersion, wellFormedJson, type Database } from './database.ts'
import { notDeleted } from './tombstone.ts'

const parse = (value: unknown) => JSON.parse(String(value))

const accessRole = (role: string) => (role === 'view' ? 'view' : 'edit')
const newToken = () => Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
export async function invite(db: Database, owner: string, session: string, name: string, role = 'edit') {
  const granted = accessRole(role)
  const token = newToken()
  // The lock makes this wait for an account deletion, and then find that the session is gone.
  const [[row]] = await db.atomic([
    sql`insert into tandem.invites(token,owner,session,name,created,role) select ${token}::text,${owner}::text,${session}::text,${name}::text,${Date.now()}::bigint,${granted}::text from tandem.sessions where owner=${owner} and id=${session} and metadata is not null for key share on conflict (owner,session) do update set name=excluded.name, role=excluded.role returning token`,
  ])
  return row ? String(row.token) : null
}
export async function inviteLink(db: Database, owner: string, session: string) {
  const [[row]] = await db.atomic([
    sql`select role from tandem.invites where owner=${owner} and session=${session}`,
  ])
  return row ? accessRole(String(row.role)) : null
}

// First in whatever ends a membership, so a message that is being stored is there afterwards. An account
// deletion finds the person's sessions by their memberships and messages (ADR-0004).
const lockSession = (owner: string, session: string) =>
  sql`select 1 from tandem.sessions where owner=${owner} and id=${session} for update`

export async function stopSharing(db: Database, owner: string, session: string) {
  await db.atomic([
    lockSession(owner, session),
    sql`delete from tandem.invites where owner=${owner} and session=${session}`,
    sql`delete from tandem.members where owner=${owner} and session=${session}`,
  ])
}

export async function join(db: Database, member: string, name: string, token: string) {
  const [[found]] = await db.atomic([
    sql`select owner,session,name from tandem.invites where token=${token}`,
  ])
  if (!found) return null
  const owner = String(found.owner),
    session = String(found.session)
  if (owner !== member)
    // The lock makes this wait for a removal in progress, and then find that the link has changed.
    await db.atomic([
      sql`insert into tandem.members(owner,session,member,name,joined,role) select ${owner}::text,${session}::text,${member}::text,${name}::text,${Date.now()}::bigint,i.role from tandem.invites i where i.token=${token} and ${notDeleted(member)} for share on conflict (owner,session,member) do update set name=excluded.name, role=case when tandem.members.role='edit' then 'edit' else excluded.role end`,
    ])
  return { owner, session, name: String(found.name) }
}

export async function leave(db: Database, owner: string, session: string, member: string) {
  await db.atomic([
    lockSession(owner, session),
    sql`delete from tandem.members where owner=${owner} and session=${session} and member=${member}`,
  ])
}

export async function memberships(db: Database, member: string) {
  const [rows] = await db.atomic([
    sql`select m.owner,m.session,m.role,(select i.name from tandem.invites i where i.owner=m.owner and i.session=m.session order by i.created limit 1) as name from tandem.members m where m.member=${member} and exists (select 1 from tandem.invites i where i.owner=m.owner and i.session=m.session) order by m.joined desc`,
  ])
  return rows.map((r) => ({
    owner: String(r.owner),
    session: String(r.session),
    name: String(r.name),
    role: accessRole(String(r.role)),
  }))
}
export async function roleOf(db: Database, owner: string, session: string, user: string) {
  if (owner === user) return 'owner' as const
  const [[row]] = await db.atomic([
    sql`select role from tandem.members where owner=${owner} and session=${session} and member=${user}`,
  ])
  return row ? accessRole(String(row.role)) : null
}
// Someone whose access is taken away still knows the link, and opening it would give the access back.
// So the link changes with it, in the same transaction (ADR-0050).
const replaceLink = (owner: string, session: string, member: string, only = sql`true`) =>
  sql`update tandem.invites set token=${newToken()} where owner=${owner} and session=${session} and exists (select 1 from tandem.members where owner=${owner} and session=${session} and member=${member} and ${only})`
export async function setRole(
  db: Database,
  owner: string,
  session: string,
  member: string,
  role: string,
) {
  if (member === owner) return false
  const granted = accessRole(role)
  const results = await db.atomic([
    ...(granted === 'view' ? [replaceLink(owner, session, member, sql`role='edit'`)] : []),
    sql`update tandem.members set role=${granted} where owner=${owner} and session=${session} and member=${member} returning member`,
  ])
  return results.at(-1)!.length > 0
}
export async function removeMember(db: Database, owner: string, session: string, member: string) {
  await db.atomic([
    lockSession(owner, session),
    replaceLink(owner, session, member),
    sql`delete from tandem.members where owner=${owner} and session=${session} and member=${member}`,
  ])
}

const allowed = (owner: string, session: string, user: string) =>
  sql`(${owner}::text=${user}::text or exists (select 1 from tandem.members where owner=${owner} and session=${session} and member=${user}))`

// What guests receive of a session's own record. Listed one by one, so a new field stays with the owner
// until someone decides otherwise (ADR-0051). The browser hides the owner's fields too (src/storage.ts).
const viewerFields = [
  'title',
  'mode',
  'updated',
  'team',
  'roles',
  'lead',
  'target',
  'context',
  'comparisons',
  'picks',
  'summary',
  'cover',
  'imports',
  'gone',
  'dropped',
]
const editorFields = [...viewerFields, 'workingDraft', 'draftBase', 'draftCover', 'proposal', 'decisions']
const visible = (metadata: Record<string, unknown>, role: string | null) => {
  if (role === 'owner') return metadata
  const fields = role === 'edit' ? editorFields : viewerFields
  return Object.fromEntries(Object.entries(metadata).filter(([key]) => fields.includes(key)))
}

// Turns after the first `after`, in the order they were saved, with everything else in full.
export async function readShared(db: Database, owner: string, session: string, user: string, after = 0) {
  const access = allowed(owner, session, user)
  const [[record], turns, versions, members] = await db.atomic([
    sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null and ${access}`,
    sql`select body from tandem.turns where owner=${owner} and session=${session} and ${access} order by seq offset ${after}::int`,
    sql`select body from tandem.versions where owner=${owner} and session=${session} and ${access} order by number`,
    sql`select member,name,role from tandem.members where owner=${owner} and session=${session} and ${access} order by joined`,
  ])
  if (!record) return null
  const role = await roleOf(db, owner, session, user)
  return {
    metadata: visible(parse(record.metadata), role),
    messages: turns.map((t) => parse(t.body)),
    versions: versions.map((v) => parse(v.body)),
    members: members.map((m) => ({
      id: String(m.member),
      name: String(m.name),
      role: accessRole(String(m.role)),
    })),
    role,
    // Only what is returned here. A turn saved during these reads is left for the next check.
    total: after + turns.length,
  }
}
type DraftAgent = {
  family: string
  handle: string
  accountId?: string
  modelId?: string
  name?: string
  pricing?: { prompt?: string | number; completion?: string | number }
}
// The owner's browser loads every session at once, so one that guests could fill without end would stop the
// owner from opening Tandem. Past this size, in bytes of text, guests can only read and delete. The owner has
// no limit. One request can go over it by what it holds, at most 8 MB.
export const guestLimit = 25_000_000
const room = (owner: string, session: string, user: string) =>
  user === owner
    ? sql`true`
    : sql`(select coalesce(sum(size),0) from (select octet_length(metadata) as size from tandem.sessions where owner=${owner} and id=${session} union all select octet_length(body) from tandem.turns where owner=${owner} and session=${session} union all select octet_length(body) from tandem.versions where owner=${owner} and session=${session}) parts) < ${guestLimit}::int`

// Keep only the fields the picker understands. An editor can change the shared
// selection; they cannot attach arbitrary metadata to a model.
function cleanTeam(team: DraftAgent[], roles: Record<string, Role> | undefined, lead = '') {
  const seen = new Set<string>()
  const agents = []
  const jobs: Record<string, Role> = {}
  for (const agent of team) {
    const key = agent.handle.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const pricing = agent.pricing
    agents.push({
      family: agent.family,
      handle: agent.handle,
      ...(agent.accountId ? { accountId: agent.accountId } : {}),
      ...(agent.modelId ? { modelId: agent.modelId } : {}),
      ...(agent.name ? { name: agent.name } : {}),
      ...(pricing && (pricing.prompt != null || pricing.completion != null)
        ? {
            pricing: {
              ...(pricing.prompt != null ? { prompt: pricing.prompt } : {}),
              ...(pricing.completion != null ? { completion: pricing.completion } : {}),
            },
          }
        : {}),
    })
    const job = roles && Object.hasOwn(roles, agent.handle) ? roles[agent.handle] : undefined
    jobs[agent.handle] = {
      name: job?.name || '',
      task: job?.task || '',
      ...(job?.step ? { step: job.step } : {}),
      ...(job?.chosen ? { chosen: true } : {}),
    }
  }
  return {
    team: agents,
    roles: jobs,
    lead: agents.some((agent) => agent.handle === lead) ? lead : agents[0]?.handle || '',
  }
}
export async function saveDraft(
  db: Database,
  owner: string,
  session: string,
  user: string,
  sent: {
    gone?: string[]
    context?: { brief: string; audience: string; constraints: string; format: string }
    comparisons?: Record<string, unknown>
    picks?: Record<string, string>
    summary?: { text: string; through: string } | null
    workingDraft?: string | null
    proposal?: unknown
    decisions?: unknown
    versions?: { number: number; tag: string; time: number; text: string }[]
    team?: DraftAgent[]
    roles?: Record<string, Role>
    lead?: string
  },
) {
  const role = await roleOf(db, owner, session, user)
  if (role !== 'edit' && role !== 'owner') return role ? 'forbidden' : null
  const { gone: heard = [], ...draft } = sent
  // An editor can save the draft they are writing. Only the owner can put an older version back.
  if (role !== 'owner' && (sent.versions || []).some((version) => /^Restored\b/i.test(version.tag)))
    return 'restore'
  // Read, patch, then write only if the row still holds the text that was read, so an owner save
  // landing in between is kept, not overwritten (ADR-0012). Compared as text: Postgres JSON parsing
  // refuses the \u0000 and lone surrogate escapes JSON.stringify can write (ADR-0013).
  // ponytail: 3 tries, then throw (a 500; the guest writer requeues and retries). A session
  // rewritten faster than that needs a merge in SQL or a per-session lock.
  for (let tries = 0; tries < 3; tries++) {
    const [[row]] = await db.atomic([
      sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
    ])
    if (!row) return null
    const read = String(row.metadata)
    const metadata = parse(read) as Record<string, unknown>
    // A file deleted while this copy was on its way stays deleted (ADR-0028).
    const patch = goneFrom(draft, metadata.gone).reduce((next, id) => withoutCopies(next, id), draft)
    // The patch has no files, so the owner's stay.
    if (patch.context) metadata.context = { ...(metadata.context as object), ...patch.context }
    if (patch.picks) metadata.picks = patch.picks
    // A summary from a tab that has not heard of every deleted file can repeat what one said.
    const late = Array.isArray(metadata.gone) && metadata.gone.some((id) => !heard.includes(id))
    if (patch.summary && !late) metadata.summary = patch.summary
    else if (patch.summary === null) delete metadata.summary
    if (patch.comparisons)
      metadata.comparisons = Object.fromEntries(
        Object.entries({ ...(metadata.comparisons as object), ...patch.comparisons }).slice(-40),
      )
    if (typeof patch.workingDraft === 'string') metadata.workingDraft = patch.workingDraft
    else if (patch.workingDraft === null) delete metadata.workingDraft
    if (patch.proposal) metadata.proposal = patch.proposal
    else if (patch.proposal === null) {
      delete metadata.proposal
      delete metadata.decisions
    }
    if (Array.isArray(patch.decisions) && patch.proposal) metadata.decisions = patch.decisions
    if (Array.isArray(patch.team)) {
      const models = cleanTeam(patch.team, patch.roles, patch.lead)
      metadata.team = models.team
      metadata.roles = models.roles
      metadata.lead = models.lead
      metadata.target = 'all'
    }
    const written = JSON.stringify(metadata)
    const space = room(owner, session, user)
    const queries = [
      lockSession(owner, session),
      sql`select ${space} as ok`,
      sql`update tandem.sessions set metadata=${written}, updated=${Date.now()}::bigint where owner=${owner} and id=${session} and metadata=${read} and ${space} returning id`,
    ]
    // Versions land only with the draft they belong to. A retry repeats them harmlessly.
    const dropped = Array.isArray(metadata.dropped) ? metadata.dropped : []
    const versions = patch.versions || []
    // The others were deleted by the owner while this copy was on its way.
    const kept = versions.filter((version) => !dropped.includes(version.number))
    const guard = sql`exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata=${written}) and ${space}`
    for (const version of kept) queries.push(insertVersion(owner, session, version, dropped, guard))
    const [, [free], updated, ...added] = await db.atomic(queries)
    // Also when the versions before one filled the session. A retry finds those saved.
    if (!free.ok || added.some((rows) => updated.length && !rows.length)) return 'full'
    if (updated.length)
      return {
        versions: versions.map((version) => {
          const at = kept.indexOf(version)
          return at < 0 ? null : Number(added[at][0].number)
        }),
      }
  }
  console.warn('Tandem draft save: lost every try in session', session)
  throw new Error('Draft save lost to concurrent writes')
}

/** Keeps a picture from a member's message. Only one that a message there has attached, and that was not deleted. */
export async function addImage(db: Database, owner: string, session: string, user: string, id: string, data: string) {
  const role = await roleOf(db, owner, session, user)
  if (role !== 'edit' && role !== 'owner') return
  await db.atomic([
    lockSession(owner, session),
    sql`insert into tandem.draft_images(owner,session,id,data) select ${owner}::text,${session}::text,${id}::text,${data}::text where exists (select 1 from tandem.turns where owner=${owner} and session=${session} and position(${id} in body)>0 and jsonb_path_exists(body::jsonb, '$.attachments[*] ? (@.kind == "image" && @.id == $id)', jsonb_build_object('id',${id}::text))) and ${allowed(owner, session, user)} on conflict do nothing`,
  ])
}
export async function appendTurns(
  db: Database,
  owner: string,
  session: string,
  user: string,
  name: string,
  messages: { author: string; manual?: unknown; replaces?: unknown; attachments?: Attachment[] }[],
) {
  const role = await roleOf(db, owner, session, user)
  if (role !== 'edit' && role !== 'owner') return role === 'view' ? 'view' : null
  // Written only if the session still holds what was read, as saveDraft does: a file can be deleted
  // in between.
  for (let tries = 0; tries < 3; tries++) {
    const [[record]] = await db.atomic([
      sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
    ])
    if (!record) return null
    const read = String(record.metadata)
    const { team, gone } = parse(read) as { team?: unknown; gone?: unknown }
    const handles = new Set(
      (Array.isArray(team) ? team : []).map((agent) => handleKey(agent?.handle)).filter(Boolean),
    )
    // ADR-0012: only 'You', a handle in the saved team, or an imported turn is stored. ADR-0068: also a model
    // that stood in, under a name from Tandem's own list.
    const kept = messages.filter((m) => {
      if (m.author === 'You' || m.manual === true) return true
      const key = handleKey(m.author)
      return !!key && key !== 'you' && (handles.has(key) || isModelName(key))
    })
    const skipped = messages.length - kept.length
    if (skipped) console.warn('Tandem shared turns: skipped', skipped, 'in session', session)
    // ADR-0022: a member may replace model replies and their own messages, never someone else's.
    const wanted = kept.flatMap((m) => (Array.isArray(m.replaces) ? m.replaces.slice(0, 500) : []))
    const theirs = new Set<unknown>()
    if (wanted.length && user !== owner) {
      const [rows] = await db.atomic([
        sql`select body from tandem.turns where owner=${owner} and session=${session} and id in (select value from json_array_elements_text(${wellFormedJson(wanted.map(String))}::json))`,
      ])
      for (const row of rows) {
        const turn = parse(row.body) as { id: string; author: string; byId?: string; manual?: boolean }
        if ((turn.author === 'You' || turn.manual) && turn.byId !== user) theirs.add(turn.id)
      }
    }
    const replaces = (ids: unknown) =>
      Array.isArray(ids)
        ? ids.slice(0, 500).filter((id) => typeof id === 'string' && !theirs.has(id))
        : undefined
    // by/byId always come from the signed-in member, never the client: on their own messages and on
    // turns they import (ADR-0012), and on nothing else. Sources are dropped: only Tandem's own search
    // may put links under a reply, so a member cannot plant them (ADR 0010).
    const rows = wellFormedJson(
      // A file deleted while these were on their way stays deleted (ADR-0028).
      goneFrom(kept, gone).reduce((turns, id) => turns.map((m) => withoutFile(m, id)), kept).map((m) => ({
        ...m,
        sources: undefined,
        replaces: replaces(m.replaces),
        by: undefined,
        byId: undefined,
        // Readers treat any truthy manual as imported, so only the boolean the filter accepted is kept.
        manual: m.manual === true || undefined,
        ...((m.author === 'You' || m.manual === true) && { by: name, byId: user }),
      })),
    )
    const space = room(owner, session, user)
    const [held, [free], inserted] = await db.atomic([
      // One save at a time, so turns become visible in the order of `seq`, which readShared counts on.
      sql`select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata=${read} for update`,
      sql`select ${space} as ok`,
      sql`insert into tandem.turns(owner,session,id,body) select ${owner}::text,${session}::text,t.value->>'id',t.value::text from json_array_elements(${rows}::json) with ordinality as t(value,n) where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata=${read}) and ${allowed(owner, session, user)} and ${space} order by t.n on conflict do nothing returning id`,
    ])
    if (!free.ok) return 'full'
    if (held.length) return { saved: inserted.length, skipped }
  }
  throw new Error('Messages lost to concurrent writes')
}
// Case-insensitive over printable ASCII only. Handles are ASCII (src/models.ts:62, sharedHandle in
// api.ts), and toLowerCase alone would let the Kelvin sign U+212A match "k". Spaces never match.
const handleKey = (value: unknown) =>
  typeof value === 'string' && /^[\x21-\x7e]+$/.test(value) ? value.toLowerCase() : ''

export async function access(db: Database, owner: string, session: string, user: string) {
  const [[row]] = await db.atomic([
    sql`select 1 as ok from tandem.sessions where owner=${owner} and id=${session} and metadata is not null and ${allowed(owner, session, user)}`,
  ])
  return !!row
}
