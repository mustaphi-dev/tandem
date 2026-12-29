-- A read-only copy of a synthesis that anyone with the link can open, without the chat (ADR-0037).
-- Its own table, so a session's public link and its document can be turned off separately.
create table tandem.public_documents (
  token text primary key,
  owner text not null,
  session text not null,
  created bigint not null,
  body text not null,
  reports text not null default '[]',
  unique (owner, session)
);
alter table tandem.public_documents enable row level security;
