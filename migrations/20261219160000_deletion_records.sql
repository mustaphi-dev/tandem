-- One row per deleted account, kept 12 months, to spot sign-up and delete cycles on the free
-- allowance (ADR-0009). No user id, no email: email_hash is an HMAC of the normalised email
-- keyed by TANDEM_EMAIL_HASH_KEY, which never enters the database.
create table tandem.deletion_records (
  email_hash text not null,
  signed_up timestamptz not null,
  deleted date not null,
  tokens_used bigint not null,
  days_used int not null,
  -- A retry of the same deletion adds nothing; a second account with the same email adds a row.
  primary key (email_hash, signed_up)
);
create index deletion_records_deleted_idx on tandem.deletion_records (deleted);
alter table tandem.deletion_records enable row level security;
-- Set by hand during an investigation: held records outlive the 12 months, and the inactivity
-- sweep skips a held live account (ADR-0009, "Operating it").
create table tandem.holds (
  email_hash text primary key,
  since date not null default (now() at time zone 'utc')::date
);
alter table tandem.holds enable row level security;
