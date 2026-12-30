-- Counts what account deletions and deleted syntheses left behind before #262, #264 and #266.
-- It is one SELECT, so it changes nothing. It prints counts only: no names, IDs or text.
--   aws amplifygen3 db query --file scripts/count-leftovers.sql --env preview
-- Docker must be running, or name a psql of version 16 or later with --psql.
-- For the live data, use --env production.
-- "Accounts that exist" is there to check the rest: if it is 0 or far too low, ignore the other counts.
with
live as (select id::text as id from auth."user"),
-- Every table with an owner column but the deletion marks, as in server/deletion.ts.
owned as (
  select 'sessions' as name, owner from tandem.sessions
  union all select 'turns', owner from tandem.turns
  union all select 'versions', owner from tandem.versions
  union all select 'draft_images', owner from tandem.draft_images
  union all select 'accounts', owner from tandem.accounts
  union all select 'challenges', owner from tandem.challenges
  union all select 'usage', owner from tandem.usage
  union all select 'account_usage', owner from tandem.account_usage
  union all select 'invites', owner from tandem.invites
  union all select 'members', owner from tandem.members
  union all select 'public_pages', owner from tandem.public_pages
  union all select 'public_documents', owner from tandem.public_documents
  union all select 'locks', owner from tandem.locks
  union all select 'last_visit', owner from tandem.last_visit
),
-- Who wrote each message in a shared session.
authors as (
  select owner, session, body::jsonb->>'by' as name, body::jsonb->>'byId' as id,
    body::jsonb->>'byId' in (select id from live) as known
  from tandem.turns where body::jsonb->>'byId' is not null
),
-- Pages the app offers no button for: it needs a message, or a saved synthesis, in a session that is there.
stuck as (
  select 'session' as kind from tandem.public_pages p
  where not exists (select 1 from tandem.sessions s where s.owner=p.owner and s.id=p.session and s.metadata is not null)
    or not exists (select 1 from tandem.turns t where t.owner=p.owner and t.session=p.session)
  union all
  select 'synthesis' from tandem.public_documents p
  where not exists (select 1 from tandem.sessions s where s.owner=p.owner and s.id=p.session and s.metadata is not null)
    or not exists (select 1 from tandem.versions v where v.owner=p.owner and v.session=p.session)
)
select what, found from (
  select 0 as place, 'Accounts that exist' as what, count(*) as found from live
  union all
  select 1, 'Messages with the name and ID of a deleted account', count(*) from authors
  where not known and id <> 'former-member'
  union all
  select 2, 'Memberships of a deleted account', count(*) from tandem.members
  where member not in (select id from live)
  union all
  -- A page stores first names without IDs. So this counts a page if a deleted account wrote in its
  -- session, and it shows a name that nobody else there has. Two people with one first name hide each other.
  select 3, 'Public pages that may show the name of a deleted account', count(*) from tandem.public_pages p
  where exists (select 1 from authors a where a.owner=p.owner and a.session=p.session and not a.known)
    and exists (
      select 1 from jsonb_array_elements(p.body::jsonb->'messages') m
      where (m->>'person')::boolean and m->>'author' not in (p.body::jsonb->>'by', 'Guest', 'Former')
        and not exists (
          select 1 from authors a where a.owner=p.owner and a.session=p.session and a.known
            and left(split_part(btrim(regexp_replace(a.name, '\s+', ' ', 'g')), ' ', 1), 40) = m->>'author'
        )
    )
  union all
  select 4, 'Public session pages that the app cannot turn off', count(*) from stuck where kind='session'
  union all
  select 5, 'Public synthesis pages that the app cannot turn off', count(*) from stuck where kind='synthesis'
  union all
  -- A table without any rows is not listed.
  select 6, 'Rows owned by a deleted account, in ' || name,
    count(*) filter (where owner not in (select id from live))
  from owned group by name
) counts
order by place, what;
