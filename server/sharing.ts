import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'

const parse = (value: unknown) => JSON.parse(String(value))

export async function invite(db: Database, owner: string, session: string, name: string) {
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url')
  const [[row]] = await db.atomic([
    sql`insert into tandem.invites(token,owner,session,name,created) select ${token}::text,${owner}::text,${session}::text,${name}::text,${Date.now()}::bigint where exists (select 1 from tandem.sessions where owner=${owner} and id=${session} and metadata is not null) on conflict (owner,session) do update set name=excluded.name returning token`,
  ])
  return row ? String(row.token) : null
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
      sql`insert into tandem.members(owner,session,member,name,joined) values (${owner}::text,${session}::text,${member}::text,${name}::text,${Date.now()}::bigint) on conflict (owner,session,member) do update set name=excluded.name`,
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
    sql`select m.owner,m.session,i.name from tandem.members m join tandem.invites i on i.owner=m.owner and i.session=m.session where m.member=${member} order by m.joined desc`,
  ])
  return rows.map((r) => ({ owner: String(r.owner), session: String(r.session), name: String(r.name) }))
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
    sql`select name from tandem.members where owner=${owner} and session=${session} and ${access} order by joined`,
    sql`select count(*)::int as total from tandem.turns where owner=${owner} and session=${session} and ${access}`,
  ])
  if (!record) return null
  return {
    metadata: parse(record.metadata),
    messages: turns.map((t) => parse(t.body)),
    versions: versions.map((v) => parse(v.body)),
    members: members.map((m) => String(m.name)),
    total: Number(count.total),
  }
}

export async function appendTurns(
  db: Database,
  owner: string,
  session: string,
  user: string,
  name: string,
  messages: { author: string }[],
) {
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
