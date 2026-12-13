-- Daily token use of the built-in models, per owner, for the included allowance.
create table tandem.usage (
  owner text not null,
  day date not null,
  tokens bigint not null default 0,
  primary key (owner, day)
);
create index usage_day_idx on tandem.usage (day);
alter table tandem.usage enable row level security;
