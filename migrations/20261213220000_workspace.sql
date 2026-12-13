-- Tandem workspace storage. Only the API server reads and writes these tables,
-- through the admin connection, and it scopes every query to the signed-in owner.
-- The schema is not served by the Data API; RLS without policies denies any other role.
create schema tandem;

create table tandem.sessions (
  owner text not null,
  id text not null,
  revision text not null,
  metadata text,
  updated bigint not null,
  primary key (owner, id)
);

create table tandem.turns (
  owner text not null,
  session text not null,
  id text not null,
  seq bigint generated always as identity,
  body text not null,
  primary key (owner, session, id)
);
create index turns_owner_seq_idx on tandem.turns (owner, seq);

create table tandem.versions (
  owner text not null,
  session text not null,
  number integer not null,
  tag text not null,
  created bigint not null,
  body text not null,
  primary key (owner, session, number)
);

create table tandem.draft_images (
  owner text not null,
  session text not null,
  id text not null,
  data text not null,
  primary key (owner, session, id)
);

create table tandem.accounts (
  owner text not null,
  id text not null,
  sealed text not null,
  primary key (owner, id)
);

create table tandem.challenges (
  owner text not null,
  state text not null,
  account text not null,
  verifier text not null,
  expires bigint not null,
  primary key (owner, state)
);

alter table tandem.sessions enable row level security;
alter table tandem.turns enable row level security;
alter table tandem.versions enable row level security;
alter table tandem.draft_images enable row level security;
alter table tandem.accounts enable row level security;
alter table tandem.challenges enable row level security;
