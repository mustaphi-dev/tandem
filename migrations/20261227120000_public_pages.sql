-- A read-only copy of a session that anyone with the link can open (ADR-0026). It holds only what
-- the page shows, as it was when the owner published it. Reports of illegal content stay with it.
create table tandem.public_pages (
  token text primary key,
  owner text not null,
  session text not null,
  created bigint not null,
  body text not null,
  reports text not null default '[]',
  unique (owner, session)
);
alter table tandem.public_pages enable row level security;
