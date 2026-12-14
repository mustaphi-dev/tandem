import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'

const parse = (value: unknown) => JSON.parse(String(value))

const accessRole = (role: string) => (role === 'view' ? 'view' : 'edit')
export async function invite(db: Database, owner: string, session: string, name: string, role = 'edit') {
  const granted = accessRole(role)
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
  const [[row]] = await db.atomic([
    sql`insert into tandem.invites(token,owner,session,name,created,role) select ${token}::text,${owner}::text,${session}::text,${name}::text,${Date.now()}::bigint,${granted}::text where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null) on conflict (owner,session) do update set name=excluded.name, role=excluded.role returning token`,
  ])
  return row ? String(row.token) : null
}
export async function inviteLink(db: Database, owner: string, session: string) {
  const [[row]] = await db.atomic([
    sql`select role from tandem.invites where owner=${owner} and session=${session}`,
  ])
  return row ? accessRole(String(row.role)) : null
}

export async function stopSharing(db: Database, owner: string, session: string) {
  await db.atomic([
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
    await db.atomic([
      sql`insert into tandem.members(owner,session,member,name,joined,role) select ${owner}::text,${session}::text,${member}::text,${name}::text,${Date.now()}::bigint,i.role from tandem.invites i where i.token=${token} on conflict (owner,session,member) do update set name=excluded.name, role=case when tandem.members.role='edit' then 'edit' else excluded.role end`,
    ])
  return { owner, session, name: String(found.name) }
}

export async function leave(db: Database, owner: string, session: string, member: string) {
  await db.atomic([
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
export async function setRole(
  db: Database,
  owner: string,
  session: string,
  member: string,
  role: string,
) {
  if (member === owner) return false
  const granted = accessRole(role)
  const [rows] = await db.atomic([
    sql`update tandem.members set role=${granted} where owner=${owner} and session=${session} and member=${member} returning member`,
  ])
  return rows.length > 0
}
export async function removeMember(db: Database, owner: string, session: string, member: string) {
  await db.atomic([
    sql`delete from tandem.members where owner=${owner} and session=${session} and member=${member}`,
  ])
}

const allowed = (owner: string, session: string, user: string) =>
  sql`(${owner}::text=${user}::text or exists (select 1 from tandem.members where owner=${owner} and session=${session} and member=${user}))`

// Turns after the first `after`, in the order they were saved, with everything else in full.
export async function readShared(db: Database, owner: string, session: string, user: string, after = 0) {
  const access = allowed(owner, session, user)
  const [[record], turns, versions, members, [count]] = await db.atomic([
    sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null and ${access}`,
    sql`select body from tandem.turns where owner=${owner} and session=${session} and ${access} order by seq offset ${after}::int`,
    sql`select body from tandem.versions where owner=${owner} and session=${session} and ${access} order by number`,
    sql`select member,name,role from tandem.members where owner=${owner} and session=${session} and ${access} order by joined`,
    sql`select count(*)::int as total from tandem.turns where owner=${owner} and session=${session} and ${access}`,
  ])
  if (!record) return null
  return {
    metadata: parse(record.metadata),
    messages: turns.map((t) => parse(t.body)),
    versions: versions.map((v) => parse(v.body)),
    members: members.map((m) => ({
      id: String(m.member),
      name: String(m.name),
      role: accessRole(String(m.role)),
    })),
    role: await roleOf(db, owner, session, user),
    total: Number(count.total),
  }
}
export async function saveDraft(
  db: Database,
  owner: string,
  session: string,
  user: string,
  patch: {
    context?: { brief: string; audience: string; constraints: string; format: string }
    workingDraft?: string | null
    proposal?: unknown
    decisions?: unknown
    versions?: { number: number; tag: string; time: number; text: string }[]
  },
) {
  const role = await roleOf(db, owner, session, user)
  if (role !== 'edit' && role !== 'owner') return role ? 'forbidden' : null
  const [[row]] = await db.atomic([
    sql`select metadata from tandem.sessions where owner=${owner} and id=${session} and metadata is not null`,
  ])
  if (!row) return null
  const metadata = parse(row.metadata) as Record<string, unknown>
  if (patch.context) metadata.context = patch.context
  if (patch.workingDraft) metadata.workingDraft = patch.workingDraft
  else if (patch.workingDraft === null) delete metadata.workingDraft
  if (patch.proposal) metadata.proposal = patch.proposal
  else if (patch.proposal === null) delete metadata.proposal
  if (patch.decisions) metadata.decisions = patch.decisions
  const queries = [
    sql`update tandem.sessions set metadata=${JSON.stringify(metadata)}, updated=${Date.now()}::bigint where owner=${owner} and id=${session}`,
  ]
  for (const version of patch.versions || []) {
    const body = JSON.stringify(version)
    queries.push(
      sql`insert into tandem.versions(owner,session,number,tag,created,body) values (${owner},${session},${version.number}::int,${version.tag},${version.time}::bigint,${body}) on conflict (owner,session,number) do nothing`,
    )
  }
  await db.atomic(queries)
  return 'saved'
}

export async function appendTurns(
  db: Database,
  owner: string,
  session: string,
  user: string,
  name: string,
  messages: { author: string }[],
) {
  const role = await roleOf(db, owner, session, user)
  if (role !== 'edit' && role !== 'owner') return role === 'view' ? 'view' : null
  // A member's own messages always carry their identity, whatever the client sent.
  const rows = JSON.stringify(
    messages.map((m) => (m.author === 'You' ? { ...m, by: name, byId: user } : m)),
  )
  const [inserted] = await db.atomic([
    sql`insert into tandem.turns(owner,session,id,body) select ${owner}::text,${session}::text,t.value->>'id',t.value::text from json_array_elements(${rows}::json) with ordinality as t(value,n) where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null) and ${allowed(owner, session, user)} order by t.n on conflict do nothing returning id`,
  ])
  return inserted.length
}

export async function access(db: Database, owner: string, session: string, user: string) {
  const [[row]] = await db.atomic([
    sql`select 1 as ok from tandem.sessions where owner=${owner} and id=${session} and metadata is not null and ${allowed(owner, session, user)}`,
  ])
  return !!row
}
