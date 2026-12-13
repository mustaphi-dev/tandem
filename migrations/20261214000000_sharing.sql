-- An owner can share a session through one invite link. Members read the session
-- and append turns; only the owner changes its settings, drafts and versions.
create table tandem.invites (
  token text primary key,
  owner text not null,
  session text not null,
  name text not null,
  created bigint not null,
  unique (owner, session)
);

create table tandem.members (
  owner text not null,
  session text not null,
  member text not null,
  name text not null,
  joined bigint not null,
  primary key (owner, session, member)
);
create index members_member_idx on tandem.members (member);

alter table tandem.invites enable row level security;
alter table tandem.members enable row level security;
