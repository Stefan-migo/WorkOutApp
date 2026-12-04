-- Community publications for workouts and sequences.
--
-- A publication is a versioned, self-contained snapshot owned by its author and kept
-- separate from the private drafts. Editing or deleting the source routine never
-- rewrites an existing publication, and copying a publication produces independent
-- private rows in the reader's library, so the author can change their copy without
-- touching anyone else's.
--
-- Snapshot contract (enforced by the writers, documented here for readers):
--   kind = 'workout'  -> {"title","description","imageUrl","intervals":[...]}
--   kind = 'sequence' -> {"title","description","repeatCount",
--                         "order":["<source id>", ...],
--                         "workouts":{"<source id>":{"title","description","imageUrl","intervals"}}}
-- `order` preserves the author's sequence, including a repeated workout, while
-- `workouts` keeps one snapshot per distinct routine so a copy never duplicates one.

create table if not exists public.publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('workout', 'sequence')),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text check (description is null or char_length(description) <= 1000),
  author_name text check (author_name is null or char_length(author_name) <= 100),
  visibility text not null default 'community' check (visibility in ('community', 'private')),
  version integer not null default 1 check (version >= 1),
  snapshot jsonb not null,
  -- Provenance of the author's own draft. Deliberately not a foreign key: deleting a
  -- private draft must not delete the publication or break existing copies.
  source_workout_id uuid,
  source_sequence_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publications_source_check check (
    (kind = 'workout' and source_workout_id is not null and source_sequence_id is null)
    or (kind = 'sequence' and source_sequence_id is not null and source_workout_id is null)
  )
);

-- One publication per source routine per author, so republishing updates in place
-- instead of piling up duplicates.
create unique index if not exists publications_owner_workout_key
  on public.publications (owner_id, source_workout_id) where source_workout_id is not null;
create unique index if not exists publications_owner_sequence_key
  on public.publications (owner_id, source_sequence_id) where source_sequence_id is not null;

create index if not exists idx_publications_discovery
  on public.publications (visibility, kind, updated_at desc);

alter table public.publications enable row level security;

-- Read: community publications are readable by any signed-in user; private ones only
-- by their owner. No join to another table, so no policy recursion and no way for a
-- private routine to become visible through a publication relationship.
drop policy if exists "Publications readable by community or owner" on public.publications;
create policy "Publications readable by community or owner" on public.publications
  for select using (visibility = 'community' or owner_id = auth.uid());

drop policy if exists "Owners create their own publications" on public.publications;
create policy "Owners create their own publications" on public.publications
  for insert with check (owner_id = auth.uid());

drop policy if exists "Owners update their own publications" on public.publications;
create policy "Owners update their own publications" on public.publications
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "Owners delete their own publications" on public.publications;
create policy "Owners delete their own publications" on public.publications
  for delete using (owner_id = auth.uid());

grant select, insert, update, delete on public.publications to authenticated;

-- Attribution of a library copy back to the publication it came from. Nullable and
-- additive: existing rows keep working, and the original publication is never
-- modified when a copy is created.
alter table public.workouts
  add column if not exists copied_from_publication uuid references public.publications(id) on delete set null;
alter table public.sequences
  add column if not exists copied_from_publication uuid references public.publications(id) on delete set null;

-- Idempotency: the same user saving the same publication twice gets the existing copy
-- back instead of a duplicate routine.
create unique index if not exists workouts_owner_copied_key
  on public.workouts (user_id, copied_from_publication) where copied_from_publication is not null;
create unique index if not exists sequences_owner_copied_key
  on public.sequences (user_id, copied_from_publication) where copied_from_publication is not null;

-- Copy a publication into the caller's library, atomically and idempotently.
--
-- `security invoker` on purpose: every insert goes through the caller's RLS, so a copy
-- can only ever land in the caller's own library, and reading the publication obeys
-- the read policy — a private publication of someone else reads as "not found" rather
-- than leaking its contents.
create or replace function public.copy_publication_to_library(publication_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  pub public.publications;
  existing_id uuid;
  new_id uuid;
  new_workout_id uuid;
  snapshot_key text;
  snapshot_item jsonb;
  old_keys text[] := '{}';
  new_ids uuid[] := '{}';
  workout_ids uuid[] := '{}';
  ord text;
  idx integer;
begin
  select * into pub from public.publications where id = publication_id;
  if not found then
    raise exception 'publication % not found or not visible', publication_id
      using errcode = 'no_data_found';
  end if;

  if pub.kind = 'workout' then
    select id into existing_id from public.workouts
      where user_id = auth.uid() and copied_from_publication = pub.id;
    if existing_id is not null then
      return existing_id;
    end if;

    insert into public.workouts (user_id, title, description, image_url, intervals, copied_from_publication)
    values (
      auth.uid(),
      pub.title,
      pub.description,
      pub.snapshot ->> 'imageUrl',
      coalesce(pub.snapshot -> 'intervals', '[]'::jsonb),
      pub.id
    )
    returning id into new_id;

    return new_id;
  end if;

  select id into existing_id from public.sequences
    where user_id = auth.uid() and copied_from_publication = pub.id;
  if existing_id is not null then
    return existing_id;
  end if;

  -- One copy per distinct routine in the snapshot, so a workout repeated in the
  -- sequence does not create duplicate routines.
  for snapshot_key, snapshot_item in
    select key, value from jsonb_each(coalesce(pub.snapshot -> 'workouts', '{}'::jsonb))
  loop
    insert into public.workouts (user_id, title, description, image_url, intervals)
    values (
      auth.uid(),
      coalesce(snapshot_item ->> 'title', 'Workout'),
      snapshot_item ->> 'description',
      snapshot_item ->> 'imageUrl',
      coalesce(snapshot_item -> 'intervals', '[]'::jsonb)
    )
    returning id into new_workout_id;

    old_keys := array_append(old_keys, snapshot_key);
    new_ids := array_append(new_ids, new_workout_id);
  end loop;

  for ord in select jsonb_array_elements_text(coalesce(pub.snapshot -> 'order', '[]'::jsonb)) loop
    idx := array_position(old_keys, ord);
    if idx is not null then
      workout_ids := array_append(workout_ids, new_ids[idx]);
    end if;
  end loop;

  insert into public.sequences (user_id, title, description, workout_ids, repeat_count, copied_from_publication)
  values (
    auth.uid(),
    pub.title,
    pub.description,
    workout_ids,
    greatest(coalesce((pub.snapshot ->> 'repeatCount')::integer, 1), 1),
    pub.id
  )
  returning id into new_id;

  return new_id;
end;
$$;

grant execute on function public.copy_publication_to_library(uuid) to authenticated;
