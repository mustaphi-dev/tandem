-- Sign-in tokens are verified locally, so one issued before an account was deleted still
-- passes for the rest of its lifetime. The API refuses any owner listed here (ADR-0007).
-- Only the random user id is kept, and only rows from the last 24 hours count.
create table tandem.deleted_users (
  owner text primary key,
  deleted bigint not null
);
alter table tandem.deleted_users enable row level security;
