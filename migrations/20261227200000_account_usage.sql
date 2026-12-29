-- Daily token use of each connected account, for the chart in Settings (ADR-0031). It is kept apart
-- from tandem.usage, which counts only included models and decides the daily allowance.
create table tandem.account_usage (
  owner text not null,
  account text not null,
  day date not null,
  tokens bigint not null default 0,
  primary key (owner, day, account)
);
alter table tandem.account_usage enable row level security;
