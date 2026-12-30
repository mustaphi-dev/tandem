-- The day each signed-in user last used Tandem, for the rule that deletes a user's data
-- 3 months after their last visit (ADR-0005). One date per user, nothing else.
create table tandem.last_visit (
  owner text primary key,
  day date not null
);
create index last_visit_day_idx on tandem.last_visit (day);
alter table tandem.last_visit enable row level security;

-- Every user who already holds data starts their 3 months at this release (UTC day, like
-- the app), so nobody becomes deletable the day it ships.
insert into tandem.last_visit (owner, day)
select owner, (now() at time zone 'utc')::date from (
  select owner from tandem.sessions
  union select owner from tandem.accounts
  union select owner from tandem.usage
  union select owner from tandem.account_usage
  union select member from tandem.members
) as users;
