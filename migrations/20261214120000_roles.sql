-- Each invite grants view or edit. A person keeps the stronger role if they open both links.
alter table tandem.invites add column role text not null default 'edit';
alter table tandem.members add column role text not null default 'edit';

do $$
declare c name;
begin
  select con.conname into c
  from pg_constraint con
  where con.conrelid = 'tandem.invites'::regclass
    and con.contype = 'u'
    and pg_get_constraintdef(con.oid) not like '%role%';
  if c is not null then
    execute format('alter table tandem.invites drop constraint %I', c);
  end if;
end $$;

alter table tandem.invites add constraint invites_owner_session_role_key unique (owner, session, role);
