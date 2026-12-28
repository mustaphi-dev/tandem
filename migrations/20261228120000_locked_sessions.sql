-- Sessions held back until their owner enters a PIN, and the PIN itself, hashed (ADR-0038).
alter table tandem.sessions add column locked boolean not null default false;
create table tandem.locks (
  owner text primary key,
  salt text not null,
  hash text not null,
  tries integer not null default 0,
  -- No PIN is checked before this time, in milliseconds. 0 when nothing is held.
  until bigint not null default 0
);
alter table tandem.locks enable row level security;
