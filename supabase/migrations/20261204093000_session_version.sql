-- Optimistic concurrency token for session edits.
--
-- Editing a session rewrites the whole `intervals` JSON column. Without a token,
-- two editors (two tabs, two devices) silently overwrite each other: the second
-- write wins even though it started from stale data. Clients now send the version
-- they read and require it to still match; a mismatch is reported to the user
-- instead of overwriting.
--
-- Re-runnable, and no stored value is rewritten: existing rows legitimately start
-- at version 1 because no concurrent writer existed before this column.

alter table public.sessions
  add column if not exists version integer not null default 1;

comment on column public.sessions.version is
  'Optimistic concurrency token for session edits. Clients read it, write the expected value back as a filter, and increment it on success. A filter miss means the session changed elsewhere.';
