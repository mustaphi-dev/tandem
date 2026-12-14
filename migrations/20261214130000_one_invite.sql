-- One link per session. Its role is what a new person receives.
delete from tandem.invites a
using tandem.invites b
where a.owner = b.owner and a.session = b.session and a.token < b.token;

alter table tandem.invites drop constraint if exists invites_owner_session_role_key;
alter table tandem.invites add constraint invites_owner_session_key unique (owner, session);
